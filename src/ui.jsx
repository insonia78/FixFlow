import React, { useEffect } from 'react';
import { Wrench, X } from 'lucide-react';

export function Field({
  label,
  name,
  defaultValue = '',
  type = 'text',
  required = false,
  options,
  placeholder,
  step,
  min
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && ' *'}
      </span>
      {options ? (
        <select name={name} defaultValue={defaultValue} required={required}>
          {options.map((option) =>
            typeof option === 'string' ? (
              <option key={option} value={option}>
                {option}
              </option>
            ) : (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            )
          )}
        </select>
      ) : type === 'textarea' ? (
        <textarea name={name} defaultValue={defaultValue} placeholder={placeholder} rows="3" required={required} />
      ) : (
        <input
          name={name}
          type={type}
          defaultValue={defaultValue || ''}
          placeholder={placeholder}
          required={required}
          step={step}
          min={min}
        />
      )}
    </label>
  );
}

export function Modal({ title, children, onClose }) {
  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <Wrench size={20} strokeWidth={2.7} />
      </div>
      <span>
        fixflow<span className="brand-period">.</span>
      </span>
    </div>
  );
}
