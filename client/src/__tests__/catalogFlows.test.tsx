import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { StudentProfile } from '../types/auth';
import type { Item } from '../types/item';
import { prepareImageForUpload } from '../utils/imageUpload';

vi.mock('../utils/imageUpload', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/imageUpload')>();
  return {
    prepareImageForUpload: vi.fn(actual.prepareImageForUpload),
  };
});

const studentUser: StudentProfile = {
  id: 'student-1',
  email: '21-12345@g.batstate-u.edu.ph',
  full_name: 'Juan Dela Cruz',
  student_number: '21-12345',
  college: 'CICS',
  campus: 'Alangilan',
  contact: '09171234567',
  verification_status: 'active',
};

const sampleItem: Item = {
  id: 'item-42',
  owner_id: 'student-2',
  title: 'Casio FX-991EX Scientific Calculator',
  description: 'Solar powered scientific calculator with protective slide cover.',
  category: 'Electronics & Gadgets',
  condition: 'Like New',
  pickup_location: 'CICS 3rd Floor Lobby',
  max_borrow_days: 5,
  has_liability: true,
  liability_amount: 1200,
  liability_terms: 'Full replacement cost if LCD is cracked or lost.',
  facebook_url: 'https://www.facebook.com/maria.santos',
  image_url: null,
  status: 'available',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  owner: {
    id: 'student-2',
    full_name: 'Maria Santos',
    college: 'COE',
    campus: 'Alangilan',
  },
};

const ownedItem: Item = {
  ...sampleItem,
  id: 'item-99',
  owner_id: 'student-1',
  title: 'Staedtler Mars Tech Pen Set',
  category: 'Drafting & Art Supplies',
  has_liability: false,
  liability_amount: null,
  liability_terms: null,
  facebook_url: null,
};

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location-probe">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
}

function renderAppAt(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <App />
      <LocationProbe />
    </MemoryRouter>
  );
}

describe('Catalog, Item Detail, and Listing Form flows', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('HomePage renders featured available listings, handles quick search navigation, and recovers gracefully on fetch errors', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({ googleAuthEnabled: false, allowedEmailDomain: 'g.batstate-u.edu.ph' })
        );
      }
      if (url.startsWith('/api/items')) {
        return Promise.resolve(
          makeJsonResponse({
            items: [sampleItem],
            pagination: { page: 1, limit: 4, total: 1, totalPages: 1 },
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/');

    expect(
      await screen.findByText('Casio FX-991EX Scientific Calculator')
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Keyword or item name/i), 'multimeter');
    await user.selectOptions(screen.getByLabelText(/^Category$/i), 'Electronics & Gadgets');
    await user.selectOptions(screen.getByLabelText(/^College$/i), 'COE');
    await user.click(screen.getByRole('button', { name: /Search Listings/i }));

    await waitFor(() => {
      const probe = screen.getByTestId('location-probe').textContent ?? '';
      expect(probe).toContain('/browse?');
      expect(probe).toContain('q=multimeter');
      expect(probe).toContain('category=Electronics');
      expect(probe).toContain('college=COE');
    });
  });

  it('BrowsePage syncs search, category, college, and sort controls with URL query params and calls /api/items', async () => {
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url.startsWith('/api/items')) {
        requestedUrls.push(url);
        return Promise.resolve(
          makeJsonResponse({
            items: [sampleItem],
            pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/browse.html?q=casio&college=CICS');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse?q=casio&college=CICS');
    });

    expect(screen.getByLabelText('Search items')).toHaveValue('casio');
    expect(screen.getByLabelText('Filter by college')).toHaveValue('CICS');

    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) => u.includes('q=casio') && u.includes('college=CICS') && u.includes('status=available')
        )
      ).toBe(true);
    });

    // Change category pill, college, sort, and search keyword
    await user.click(screen.getByRole('button', { name: 'Drafting & Art Supplies' }));
    await user.selectOptions(screen.getByLabelText('Filter by college'), 'COE');
    await user.selectOptions(screen.getByLabelText('Sort items'), 'title_asc');

    const searchInput = screen.getByLabelText('Search items');
    await user.clear(searchInput);
    await user.type(searchInput, 'ruler');

    await waitFor(() => {
      const probe = screen.getByTestId('location-probe').textContent ?? '';
      expect(probe).toContain('q=ruler');
      expect(probe).toContain('category=Drafting');
      expect(probe).toContain('college=COE');
      expect(probe).toContain('sort=title_asc');
    });

    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) =>
            u.includes('q=ruler') &&
            u.includes('category=Drafting') &&
            u.includes('college=COE') &&
            u.includes('sort=title_asc')
        )
      ).toBe(true);
    });
  });

  it('legacy /item.html?id=item-42 resolves to /items/item-42, displays liability & Facebook link, and submits borrow request', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items/item-42') {
        return Promise.resolve(makeJsonResponse({ item: sampleItem }));
      }
      if (url === '/api/requests' && init?.method === 'POST') {
        return Promise.resolve(
          makeJsonResponse({ message: 'Borrow request sent.', request: { id: 'req-1' } }, 201)
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/item.html?id=item-42');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/items/item-42');
    });

    expect(
      await screen.findByRole('heading', { name: 'Casio FX-991EX Scientific Calculator' })
    ).toBeInTheDocument();
    expect(screen.getByText('Damage & Liability Compensation Required')).toBeInTheDocument();
    expect(screen.getByText(/Full replacement cost if LCD is cracked or lost\./i)).toBeInTheDocument();

    const fbLink = screen.getByRole('link', { name: /View lender Facebook profile/i });
    expect(fbLink).toHaveAttribute('href', 'https://www.facebook.com/maria.santos');

    await user.click(screen.getByRole('button', { name: /Request to Borrow/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Damage / Liability Fee:')).toBeInTheDocument();
    expect(within(dialog).getByText('₱1,200.00')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Full replacement cost if LCD is cracked or lost.')
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText(/Note to Owner/i),
      'Picking up after 2 PM class'
    );
    await user.click(within(dialog).getByRole('button', { name: /Submit Request/i }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([url, init]) => url === '/api/requests' && init?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      const payload = JSON.parse(postCall![1]!.body as string);
      expect(payload).toMatchObject({
        item_id: 'item-42',
        message: 'Picking up after 2 PM class',
      });
      expect(payload.start_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(payload.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-borrows');
    });
  });

  it('ListingFormPage validates Facebook URL, passes selected image through prepareImageForUpload, and submits FormData', async () => {
    const prepareSpy = vi.mocked(prepareImageForUpload);

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items' && init?.method === 'POST') {
        return Promise.resolve(
          makeJsonResponse({ message: 'Item listed.', item: ownedItem }, 201)
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/listing-form.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/listings/new');
    });

    await user.type(screen.getByLabelText(/Item Title/i), 'Arduino Uno Kit');
    await user.selectOptions(screen.getByLabelText(/Category/i), 'Electronics & Gadgets');
    await user.type(screen.getByLabelText(/Campus Pickup Location/i), 'CICS Lobby');
    await user.type(
      screen.getByLabelText(/Facebook Profile Link/i),
      'https://evil.example.com/not-facebook'
    );

    await user.click(screen.getByRole('button', { name: /Publish Listing/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /facebook\.com or fb\.com/i
    );

    const fbInput = screen.getByLabelText(/Facebook Profile Link/i);
    await user.clear(fbInput);
    await user.type(fbInput, 'https://www.facebook.com/juan.delacruz');

    // Toggle liability on and fill peso amount + terms
    await user.click(screen.getByRole('switch', { name: /Require Damage \/ Liability Compensation/i }));
    await user.type(screen.getByLabelText(/Compensation Amount/i), '750');
    await user.type(screen.getByLabelText(/Liability Terms/i), 'Replace board if shorted.');

    // Attach image file
    const file = new File(['fake-image-bytes'], 'kit.png', { type: 'image/png' });
    const fileInput = screen.getByLabelText(/Item Photo/i);
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('button', { name: /Publish Listing/i }));

    await waitFor(() => {
      expect(prepareSpy).toHaveBeenCalledTimes(1);
      expect(prepareSpy).toHaveBeenCalledWith(file);
    });

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([url, init]) => url === '/api/items' && init?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      const body = postCall![1]!.body as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get('title')).toBe('Arduino Uno Kit');
      expect(body.get('facebook_url')).toBe('https://www.facebook.com/juan.delacruz');
      expect(body.get('has_liability')).toBe('true');
      expect(body.get('liability_amount')).toBe('750.00');
      expect(body.get('liability_terms')).toBe('Replace board if shorted.');
      expect(body.get('image')).toBe(file);
    });

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-listings');
    });
  });

  it('ListingFormPage in edit mode via /edit-item.html?id=item-99 loads existing item and submits PATCH /api/items/item-99', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items/item-99' && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(makeJsonResponse({ item: ownedItem }));
      }
      if (url === '/api/items/item-99' && init?.method === 'PATCH') {
        return Promise.resolve(
          makeJsonResponse({ message: 'Listing updated.', item: ownedItem })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/edit-item.html?id=item-99');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/listings/item-99/edit');
    });

    const titleInput = await screen.findByDisplayValue('Staedtler Mars Tech Pen Set');
    await user.clear(titleInput);
    await user.type(titleInput, 'Staedtler Mars Tech Pen Set v2');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      const patchCall = fetchMock.mock.calls.find(
        ([url, init]) => url === '/api/items/item-99' && init?.method === 'PATCH'
      );
      expect(patchCall).toBeDefined();
      const body = patchCall![1]!.body as FormData;
      expect(body.get('title')).toBe('Staedtler Mars Tech Pen Set v2');
    });

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/items/item-99');
    });
  });

  it('HomePage recovers gracefully when /api/items fails and renders Google Sign-In link when enabled', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({ googleAuthEnabled: true, allowedEmailDomain: 'g.batstate-u.edu.ph' })
        );
      }
      if (url.startsWith('/api/items')) {
        return Promise.resolve(makeJsonResponse({ error: 'Server unavailable' }, 500));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/');

    expect(await screen.findByText('No items listed yet')).toBeInTheDocument();
    expect(await screen.findByText('Sign in with Google')).toBeInTheDocument();
  });

  it('ItemDetailPage renders owner actions (edit, toggle availability, delete) and confirms deletion via modal', async () => {
    let currentOwnedItem = { ...ownedItem };

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items/item-99' && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(makeJsonResponse({ item: currentOwnedItem }));
      }
      if (url === '/api/items/item-99/availability' && init?.method === 'PATCH') {
        currentOwnedItem = { ...currentOwnedItem, status: 'unavailable' };
        return Promise.resolve(
          makeJsonResponse({ message: 'Updated', item: currentOwnedItem })
        );
      }
      if (url === '/api/items/item-99' && init?.method === 'DELETE') {
        return Promise.resolve(makeJsonResponse({ message: 'Deleted' }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/items/item-99');

    const editLink = await screen.findByRole('link', { name: 'Edit Listing' });
    expect(editLink).toHaveAttribute('href', '/listings/item-99/edit');

    await user.click(screen.getByRole('button', { name: 'Mark Unavailable' }));
    expect(await screen.findByRole('button', { name: 'Mark Available' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete Listing' }));
    const confirmDialog = await screen.findByRole('dialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/items/item-99' && init?.method === 'DELETE'
        )
      ).toBe(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-listings');
    });
  });

  it('legacy /add-item.html redirects unauthenticated users to /signin with preserved /listings/new redirect', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({ googleAuthEnabled: false, allowedEmailDomain: 'g.batstate-u.edu.ph' })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/add-item.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/signin?redirect=%2Flistings%2Fnew'
      );
    });
  });

  it('navigating from edit mode (/listings/:id/edit) to create mode (/listings/new) via Sidebar resets all form fields cleanly', async () => {
    const richOwnedItem: Item = {
      ...ownedItem,
      description: 'Complete 4-pen drafting set with ink cartridges.',
      facebook_url: 'https://www.facebook.com/juan.delacruz',
      has_liability: true,
      liability_amount: 850,
      liability_terms: 'Replace damaged nibs.',
      image_url: 'https://example.com/tech-pens.png',
    };

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items/item-99') {
        return Promise.resolve(makeJsonResponse({ item: richOwnedItem }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/listings/item-99/edit');

    expect(await screen.findByDisplayValue('Staedtler Mars Tech Pen Set')).toBeInTheDocument();
    expect(screen.getByLabelText(/Category/i)).toHaveValue('Drafting & Art Supplies');
    expect(screen.getByLabelText(/Description/i)).toHaveValue(
      'Complete 4-pen drafting set with ink cartridges.'
    );
    expect(screen.getByLabelText(/Facebook Profile Link/i)).toHaveValue(
      'https://www.facebook.com/juan.delacruz'
    );
    expect(
      screen.getByRole('switch', { name: /Require Damage \/ Liability Compensation/i })
    ).toBeChecked();
    expect(screen.getByLabelText(/Compensation Amount/i)).toHaveValue(850);
    expect(screen.getByLabelText(/Liability Terms/i)).toHaveValue('Replace damaged nibs.');
    expect(screen.getByAltText('Selected item preview')).toHaveAttribute(
      'src',
      'https://example.com/tech-pens.png'
    );

    // Click Sidebar "List an Item" link (/listings/new)
    await user.click(screen.getByRole('link', { name: 'List an Item' }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/listings/new');
    });

    expect(screen.getByRole('heading', { name: 'List an Item' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Item Title/i)).toHaveValue('');
    expect(screen.getByLabelText(/Category/i)).toHaveValue('');
    expect(screen.getByLabelText(/^Condition$/i)).toHaveValue('Good');
    expect(screen.getByLabelText(/Campus Pickup Location/i)).toHaveValue('');
    expect(screen.getByLabelText(/Max Borrow Days/i)).toHaveValue(7);
    expect(screen.getByLabelText(/Description/i)).toHaveValue('');
    expect(screen.getByLabelText(/Facebook Profile Link/i)).toHaveValue('');
    expect(
      screen.getByRole('switch', { name: /Require Damage \/ Liability Compensation/i })
    ).not.toBeChecked();
    expect(screen.getByLabelText(/Compensation Amount/i)).toHaveValue(null);
    expect(screen.getByLabelText(/Liability Terms/i)).toHaveValue('');
    expect(screen.queryByAltText('Selected item preview')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish Listing' })).toBeInTheDocument();
  });

  it('ListingFormPage shows error card with Retry and Back to My Listings on edit-mode load failure instead of empty form', async () => {
    let shouldFail = true;

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items/item-99') {
        if (shouldFail) {
          return Promise.resolve(makeJsonResponse({ error: 'Database unavailable' }, 500));
        }
        return Promise.resolve(makeJsonResponse({ item: ownedItem }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/listings/item-99/edit');

    const errorAlert = await screen.findByRole('alert');
    expect(errorAlert).toHaveTextContent('Database unavailable');
    expect(screen.queryByLabelText(/Item Title/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Changes/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to My Listings' })).toHaveAttribute(
      'href',
      '/my-listings'
    );

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByDisplayValue('Staedtler Mars Tech Pen Set')).toBeInTheDocument();
  });

  it('ListingFormPage restores existingImageUrl preview when file selection is cancelled in edit mode', async () => {
    const itemWithPhoto: Item = {
      ...ownedItem,
      image_url: 'https://example.com/existing-photo.png',
    };

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: studentUser }));
      }
      if (url === '/api/items/item-99') {
        return Promise.resolve(makeJsonResponse({ item: itemWithPhoto }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/listings/item-99/edit');

    const preview = await screen.findByAltText('Selected item preview');
    expect(preview).toHaveAttribute('src', 'https://example.com/existing-photo.png');

    const fileInput = screen.getByLabelText(/Item Photo/i);
    const replacementFile = new File(['new-bytes'], 'replacement.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [replacementFile] } });

    await waitFor(() => {
      expect(screen.getByAltText('Selected item preview').getAttribute('src')).toMatch(
        /^data:image\/png;base64,/
      );
    });

    // Simulate cancelling the file picker (no file selected)
    fireEvent.change(fileInput, { target: { files: [] } });

    expect(screen.getByAltText('Selected item preview')).toHaveAttribute(
      'src',
      'https://example.com/existing-photo.png'
    );
  });

  it('BrowsePage debounced search does not clobber keystrokes across the 300ms URL commit', async () => {
    vi.useFakeTimers();

    try {
      const requestedUrls: string[] = [];

      fetchMock.mockImplementation((input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/auth/me') {
          return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
        }
        if (url.startsWith('/api/items')) {
          requestedUrls.push(url);
          return Promise.resolve(
            makeJsonResponse({
              items: [sampleItem],
              pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
            })
          );
        }
        return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
      });

      renderAppAt('/browse');

      await act(async () => {
        await Promise.resolve();
      });

      const searchInput = screen.getByLabelText('Search items');

      // Type with trailing space right before the 300ms commit fires
      fireEvent.change(searchInput, { target: { value: 'cal ' } });
      await act(async () => {
        vi.advanceTimersByTime(300);
        await Promise.resolve();
      });

      // URL ?q=cal is committed, yet the user's draft ("cal ") must NOT be clobbered to "cal"
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse?q=cal');
      expect(searchInput).toHaveValue('cal ');

      // Continue typing immediately after the commit
      fireEvent.change(searchInput, { target: { value: 'cal ruler' } });
      await act(async () => {
        vi.advanceTimersByTime(300);
        await Promise.resolve();
      });

      expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse?q=cal+ruler');
      expect(searchInput).toHaveValue('cal ruler');
      expect(requestedUrls.some((u) => u.includes('q=cal+ruler'))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ItemDetailPage defaults pickup and due dates using Asia/Manila timezone rather than UTC', async () => {
    // 2026-05-10T18:00:00Z is 2026-05-11 02:00:00 in Asia/Manila (UTC+8)
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-05-10T18:00:00Z') });

    try {
      fetchMock.mockImplementation((input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/auth/me') {
          return Promise.resolve(makeJsonResponse({ user: studentUser }));
        }
        if (url === '/api/items/item-42') {
          return Promise.resolve(makeJsonResponse({ item: sampleItem }));
        }
        return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
      });

      const user = userEvent.setup();
      renderAppAt('/items/item-42');

      const requestBtn = await screen.findByRole('button', { name: /Request to Borrow/i });
      await user.click(requestBtn);

      const dialog = await screen.findByRole('dialog');
      const pickupInput = within(dialog).getByLabelText(/Pickup Date/i);
      const returnInput = within(dialog).getByLabelText(/Return Date/i);

      expect(pickupInput).toHaveValue('2026-05-11');
      expect(pickupInput).toHaveAttribute('min', '2026-05-11');
      expect(returnInput).toHaveValue('2026-05-14');
      expect(returnInput).toHaveAttribute('min', '2026-05-11');
    } finally {
      vi.useRealTimers();
    }
  });
});
