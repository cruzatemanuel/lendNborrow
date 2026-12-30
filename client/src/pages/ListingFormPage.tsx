import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, JSX } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { itemsApi } from '../api/items';
import { ITEM_CATEGORIES, ITEM_CONDITIONS } from '../constants/catalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatPesoAmount } from '../utils/format';
import { prepareImageForUpload } from '../utils/imageUpload';
import { validateFacebookProfileUrl } from '../utils/validation';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Create/edit item listing form supporting Facebook profile URL validation,
 * damage/liability fee toggle & peso amount, and Phase 2 image preparation seam.
 * Keyed by `editId ?? 'new'` so create <-> edit transitions reset all form and file DOM state.
 */
export function ListingFormPage(): JSX.Element {
  const { id: editId } = useParams<{ id: string }>();
  return <ListingFormInner key={editId ?? 'new'} editId={editId} />;
}

function ListingFormInner({ editId }: { editId?: string }): JSX.Element {
  const isEdit = Boolean(editId);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('Good');
  const [pickupLocation, setPickupLocation] = useState('');
  const [maxBorrowDays, setMaxBorrowDays] = useState('7');
  const [description, setDescription] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');

  const [hasLiability, setHasLiability] = useState(false);
  const [liabilityAmount, setLiabilityAmount] = useState('');
  const [liabilityTerms, setLiabilityTerms] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');

  const [loadingItem, setLoadingItem] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const facebookInputRef = useRef<HTMLInputElement | null>(null);
  const liabilityAmountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.title = isEdit ? 'Edit Listing — lendNborrow' : 'List an Item — lendNborrow';
  }, [isEdit]);

  useEffect(() => {
    if (!editId || !user) return;
    let active = true;
    setLoadingItem(true);
    setLoadError(null);

    itemsApi
      .getItem(editId)
      .then((result) => {
        if (!active) return;
        const item = result.item;
        if (item.owner_id !== user.id) {
          showToast('You do not have permission to edit this listing.', 'error');
          navigate('/my-listings', { replace: true });
          return;
        }

        setTitle(item.title);
        setCategory(item.category);
        setCondition(item.condition || 'Good');
        setPickupLocation(item.pickup_location);
        setMaxBorrowDays(String(item.max_borrow_days ?? 7));
        setDescription(item.description || '');
        setFacebookUrl(item.facebook_url || '');

        const itemHasLiability = Boolean(
          item.has_liability && Number(item.liability_amount) > 0
        );
        setHasLiability(itemHasLiability);
        setLiabilityAmount(
          itemHasLiability ? Number(item.liability_amount).toFixed(2) : ''
        );
        setLiabilityTerms(
          itemHasLiability && item.liability_terms ? item.liability_terms : ''
        );
        const initialImageUrl = item.image_url || '';
        setExistingImageUrl(initialImageUrl);
        setImagePreviewUrl(initialImageUrl);
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof Error && err.message ? err.message : 'Failed to load item details.';
        setLoadError(msg);
        showToast('Failed to load item details.', 'error');
      })
      .finally(() => {
        if (active) {
          setLoadingItem(false);
        }
      });

    return () => {
      active = false;
    };
  }, [editId, user, navigate, showToast, reloadToken]);

  const handleToggleLiability = (checked: boolean) => {
    setHasLiability(checked);
  };

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      setImagePreviewUrl(existingImageUrl);
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      showToast('Image size exceeds the 5 MB limit.', 'error');
      event.target.value = '';
      setSelectedFile(null);
      setImagePreviewUrl(existingImageUrl);
      return;
    }

    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const result = loadEvent.target?.result;
      if (typeof result === 'string') {
        setImagePreviewUrl(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const fbValidation = validateFacebookProfileUrl(facebookUrl);
    if (!fbValidation.valid) {
      setError(fbValidation.error);
      facebookInputRef.current?.focus();
      return;
    }

    let normalizedAmount = '';
    let normalizedTerms = '';

    if (hasLiability) {
      const rawAmount = liabilityAmount.trim();
      const parsedAmount = Number(rawAmount);

      if (!rawAmount || !Number.isFinite(parsedAmount) || parsedAmount < 1) {
        setError('Please enter a valid compensation amount of at least ₱1.00.');
        liabilityAmountInputRef.current?.focus();
        return;
      }

      normalizedAmount = (Math.round(parsedAmount * 100) / 100).toFixed(2);
      normalizedTerms = liabilityTerms.trim();
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('condition', condition);
      formData.append('pickup_location', pickupLocation.trim());
      formData.append('max_borrow_days', maxBorrowDays);
      formData.append('description', description.trim());
      formData.append('facebook_url', fbValidation.url || '');
      formData.append('has_liability', hasLiability ? 'true' : 'false');
      formData.append('liability_amount', hasLiability ? normalizedAmount : '');
      formData.append('liability_terms', hasLiability ? normalizedTerms : '');

      if (selectedFile) {
        const preparedFile = await prepareImageForUpload(selectedFile);
        formData.append('image', preparedFile);
      }

      if (editId) {
        await itemsApi.updateItem(editId, formData);
        showToast('Listing updated.', 'success');
        navigate(`/items/${editId}`);
      } else {
        await itemsApi.createItem(formData);
        showToast('Item listed.', 'success');
        navigate('/my-listings');
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Failed to save listing.';
      setError(msg);
      setSubmitting(false);
    }
  };

  const formattedPeso = formatPesoAmount(liabilityAmount);
  const liabilityHelpText = formattedPeso
    ? `Required compensation fee: ${formattedPeso} (Philippine Pesos).`
    : hasLiability
      ? 'Enter the required damage or replacement compensation in Philippine Pesos (minimum ₱1.00).'
      : 'Required damage or replacement compensation in Philippine Pesos (minimum ₱1.00)';

  if (loadingItem) {
    return (
      <div className="auth-container auth-container-lg">
        <div className="loading-box" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading item details...</p>
        </div>
      </div>
    );
  }

  if (isEdit && loadError) {
    return (
      <div className="auth-container auth-container-lg">
        <div className="auth-header-left">
          <h1 className="page-title" id="form-heading">
            Edit Listing
          </h1>
          <p className="page-subtitle">
            Provide item details, maximum borrow duration, and campus pickup location
          </p>
        </div>
        <div id="load-error-card" className="empty-state" role="alert">
          <h3>Unable to load listing</h3>
          <p>{loadError}</p>
          <div className="empty-state-actions">
            <button
              type="button"
              className="btn btn-maroon btn-sm"
              onClick={() => setReloadToken((prev) => prev + 1)}
            >
              Retry
            </button>
            <Link to="/my-listings" className="btn btn-secondary btn-sm">
              Back to My Listings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-container auth-container-lg">
      <div className="auth-header-left">
        <h1 className="page-title" id="form-heading">
          {isEdit ? 'Edit Listing' : 'List an Item'}
        </h1>
        <p className="page-subtitle">
          Provide item details, maximum borrow duration, and campus pickup location
        </p>
      </div>

      {error && (
        <div id="error-alert" className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form id="item-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-group">
          <label htmlFor="title">Item Title *</label>
          <input
            type="text"
            id="title"
            required
            placeholder="e.g. Casio FX-991EX Scientific Calculator"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="category">Category *</label>
            <select
              id="category"
              required
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">Select Category</option>
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="condition">Condition</label>
            <select
              id="condition"
              value={condition}
              onChange={(event) => setCondition(event.target.value)}
            >
              {ITEM_CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="pickup_location">Campus Pickup Location *</label>
            <input
              type="text"
              id="pickup_location"
              required
              placeholder="e.g. CICS 3rd Floor Lobby, COE Building, or STEER Hub"
              value={pickupLocation}
              onChange={(event) => setPickupLocation(event.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="max_borrow_days">Max Borrow Days *</label>
            <input
              type="number"
              id="max_borrow_days"
              min={1}
              max={60}
              required
              value={maxBorrowDays}
              onChange={(event) => setMaxBorrowDays(event.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="description">Description &amp; Borrowing Notes</label>
          <textarea
            id="description"
            rows={4}
            placeholder="Include accessories, care instructions, or available handover hours..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className="form-group">
          <label htmlFor="facebook_url">Facebook Profile Link</label>
          <input
            ref={facebookInputRef}
            type="url"
            id="facebook_url"
            name="facebook_url"
            placeholder="https://www.facebook.com/your.profile"
            autoComplete="url"
            value={facebookUrl}
            onChange={(event) => setFacebookUrl(event.target.value)}
          />
          <div className="form-help">
            Optional — share your Facebook profile link so borrowers can coordinate campus handovers
          </div>
        </div>

        <div
          className={`liability-section${hasLiability ? ' is-active' : ''}`}
          id="liability-section"
        >
          <label className="liability-toggle-label" htmlFor="has_liability">
            <span className="liability-toggle-copy">
              <span className="liability-toggle-title">
                Require Damage / Liability Compensation
              </span>
              <span className="liability-toggle-sub">
                Specify a required replacement or repair fee if this item is damaged, lost, or
                improperly returned
              </span>
            </span>
            <span className="liability-switch-wrap">
              <input
                type="checkbox"
                id="has_liability"
                name="has_liability"
                className="liability-checkbox"
                role="switch"
                aria-controls="liability-fields-panel"
                aria-expanded={hasLiability}
                checked={hasLiability}
                onChange={(event) => handleToggleLiability(event.target.checked)}
              />
              <span className="liability-switch-slider" aria-hidden="true" />
            </span>
          </label>

          <div
            id="liability-fields-panel"
            className={`liability-fields-panel${hasLiability ? ' is-open' : ''}`}
            aria-hidden={!hasLiability}
          >
            <div className="liability-fields-inner">
              <div className="form-group">
                <label htmlFor="liability_amount">Compensation Amount (₱) *</label>
                <div className="currency-input-wrap">
                  <span className="currency-prefix" aria-hidden="true">
                    ₱
                  </span>
                  <input
                    ref={liabilityAmountInputRef}
                    type="number"
                    id="liability_amount"
                    name="liability_amount"
                    min={1}
                    max={99999999.99}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="e.g. 500.00"
                    disabled={!hasLiability}
                    required={hasLiability}
                    value={liabilityAmount}
                    onChange={(event) => setLiabilityAmount(event.target.value)}
                  />
                </div>
                <div className="form-help" id="liability-amount-help">
                  {liabilityHelpText}
                </div>
              </div>

              <div className="form-group liability-terms-group">
                <label htmlFor="liability_terms">Liability Terms / Conditions (Optional)</label>
                <textarea
                  id="liability_terms"
                  name="liability_terms"
                  rows={2}
                  maxLength={500}
                  placeholder="Full replacement cost if screen is cracked or charger is missing"
                  disabled={!hasLiability}
                  value={liabilityTerms}
                  onChange={(event) => setLiabilityTerms(event.target.value)}
                />
                <div className="form-help">
                  Describe what constitutes damage, missing parts, or loss for borrowers
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="image">Item Photo (Max 5 MB · JPEG, PNG, WebP)</label>
          <input
            type="file"
            id="image"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
          />
          {imagePreviewUrl && (
            <div id="img-preview-box" className="img-preview-container">
              <img id="img-preview" src={imagePreviewUrl} alt="Selected item preview" />
            </div>
          )}
        </div>

        <div className="form-actions">
          <button
            type="submit"
            id="submit-btn"
            className="btn btn-maroon btn-primary-flex"
            disabled={submitting}
          >
            {submitting
              ? isEdit
                ? 'Saving...'
                : 'Publishing...'
              : isEdit
                ? 'Save Changes'
                : 'Publish Listing'}
          </button>
          <Link to="/my-listings" className="btn btn-secondary">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
