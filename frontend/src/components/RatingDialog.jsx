import {
  useEffect,
  useId,
  useRef,
} from 'react';

import RatingForm from './RatingForm';
import './RatingDialog.css';

export default function RatingDialog({
  ratings,
  resourceType,
  resourceId,
  title,
  onClose,
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return undefined;
    }

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousOverflow;

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  function closeDialog() {
    if (!ratings.busy) {
      onClose();
    }
  }

  function handleCancel(event) {
    event.preventDefault();
    closeDialog();
  }

  return (
    <dialog
      ref={dialogRef}
      className="rating-commercial-dialog"
      aria-labelledby={headingId}
      aria-busy={ratings.busy}
      onCancel={handleCancel}
    >
      <div className="rating-dialog-toolbar">
        <strong id={headingId}>
          StylenPL | Comunidad
        </strong>

        <button
          ref={closeRef}
          type="button"
          className="rating-dialog-close"
          disabled={ratings.busy}
          onClick={closeDialog}
          aria-label="Cerrar formulario"
        >
          {'\u2715'}
        </button>
      </div>

      <RatingForm
        ratings={ratings}
        resourceType={resourceType}
        resourceId={resourceId}
        title={title}
        onCancel={closeDialog}
      />
    </dialog>
  );
}
