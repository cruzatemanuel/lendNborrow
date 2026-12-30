import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

export interface ModalOptions {
  title?: string;
  message?: string;
  body?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  isPrompt?: boolean;
  promptPlaceholder?: string;
  defaultPromptValue?: string;
}

export interface ModalContextValue {
  confirm: (opts: ModalOptions) => Promise<boolean>;
  prompt: (opts: ModalOptions) => Promise<string | null>;
}

interface ActiveModal {
  mode: 'confirm' | 'prompt';
  options: ModalOptions;
  resolveConfirm?: (value: boolean) => void;
  resolvePrompt?: (value: string | null) => void;
}

const ModalContext = createContext<ModalContextValue | undefined>(undefined);

/**
 * Provides accessible confirmation and prompt modal dialogs matching .modal-backdrop/.modal-content styles.
 */
export function ModalProvider({ children }: { children: ReactNode }) {
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [promptValue, setPromptValue] = useState<string>('');
  const activeModalRef = useRef<ActiveModal | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  activeModalRef.current = activeModal;

  const resolveCancelled = useCallback((modal: ActiveModal | null) => {
    if (!modal) return;
    if (modal.mode === 'confirm') {
      modal.resolveConfirm?.(false);
    } else {
      modal.resolvePrompt?.(null);
    }
  }, []);

  const closeWithCancel = useCallback(() => {
    const current = activeModalRef.current;
    if (!current) return;
    activeModalRef.current = null;
    setActiveModal(null);
    resolveCancelled(current);
  }, [resolveCancelled]);

  const handleConfirm = useCallback(() => {
    const current = activeModalRef.current;
    if (!current) return;
    activeModalRef.current = null;
    setActiveModal(null);
    if (current.mode === 'confirm') {
      current.resolveConfirm?.(true);
    } else {
      current.resolvePrompt?.(promptValue);
    }
  }, [promptValue]);

  useEffect(() => {
    return () => {
      resolveCancelled(activeModalRef.current);
    };
  }, [resolveCancelled]);

  useEffect(() => {
    if (!activeModal) return;

    if (activeModal.mode === 'prompt' || activeModal.options.isPrompt) {
      textareaRef.current?.focus();
    } else {
      confirmBtnRef.current?.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeWithCancel();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeModal, closeWithCancel]);

  const confirm = useCallback(
    (opts: ModalOptions): Promise<boolean> => {
      if (activeModalRef.current) {
        resolveCancelled(activeModalRef.current);
      }
      setPromptValue('');
      return new Promise<boolean>((resolve) => {
        const next: ActiveModal = {
          mode: 'confirm',
          options: opts,
          resolveConfirm: resolve,
        };
        activeModalRef.current = next;
        setActiveModal(next);
      });
    },
    [resolveCancelled]
  );

  const prompt = useCallback(
    (opts: ModalOptions): Promise<string | null> => {
      if (activeModalRef.current) {
        resolveCancelled(activeModalRef.current);
      }
      setPromptValue(opts.defaultPromptValue ?? '');
      return new Promise<string | null>((resolve) => {
        const next: ActiveModal = {
          mode: 'prompt',
          options: { ...opts, isPrompt: true },
          resolvePrompt: resolve,
        };
        activeModalRef.current = next;
        setActiveModal(next);
      });
    },
    [resolveCancelled]
  );

  const value = useMemo<ModalContextValue>(() => ({ confirm, prompt }), [confirm, prompt]);

  const opts = activeModal?.options;
  const showPromptInput =
    activeModal !== null && (activeModal.mode === 'prompt' || Boolean(opts?.isPrompt));

  return (
    <ModalContext.Provider value={value}>
      {children}
      {activeModal && opts && (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeWithCancel();
            }
          }}
        >
          <div
            className="modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="modal-header">
              <h3 id={titleId} className="modal-title">
                {opts.title ?? 'Confirmation'}
              </h3>
              <button
                type="button"
                className="modal-close"
                aria-label="Close dialog"
                onClick={closeWithCancel}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              {opts.message && (
                <p className={showPromptInput ? 'modal-intro' : undefined}>{opts.message}</p>
              )}
              {opts.body}
              {showPromptInput && (
                <textarea
                  ref={textareaRef}
                  rows={3}
                  placeholder={opts.promptPlaceholder ?? ''}
                  value={promptValue}
                  onChange={(event) => setPromptValue(event.target.value)}
                />
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={closeWithCancel}
              >
                {opts.cancelText ?? 'Cancel'}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                className="btn btn-maroon btn-sm"
                onClick={handleConfirm}
              >
                {opts.confirmText ?? 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
}

export function useModal(): ModalContextValue {
  const ctx = useContext(ModalContext);
  if (!ctx) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return ctx;
}
