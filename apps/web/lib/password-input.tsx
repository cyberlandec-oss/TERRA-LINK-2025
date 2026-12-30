'use client';

import { useState, type InputHTMLAttributes } from 'react';
import { useI18n } from './i18n';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/**
 * Campo de contraseña con botón «ojito» para mostrar u ocultar lo escrito (UX_UI §Acceso: mostrar/ocultar contraseña).
 * Permite pegar y usar gestores de contraseñas; el botón no envía el formulario y se anuncia con aria-pressed.
 */
export function PasswordInput(props: Props) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const label = visible ? t('Ocultar clave') : t('Mostrar clave');
  return (
    <div className="password-field">
      <input {...props} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        className="password-toggle"
        aria-label={label}
        title={label}
        aria-pressed={visible}
        aria-controls={props.id}
        onClick={() => setVisible((v) => !v)}
        onMouseDown={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {visible ? (
            <>
              <path d="M3 3l18 18" />
              <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c5 0 8.7 3.6 10 7-.5 1.3-1.3 2.6-2.4 3.7M6.6 6.6C4.6 7.9 3.1 9.9 2 12c1.3 3.4 5 7 10 7 1.9 0 3.6-.5 5.1-1.4" />
              <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
            </>
          ) : (
            <>
              <path d="M2 12c1.3-3.4 5-7 10-7s8.7 3.6 10 7c-1.3 3.4-5 7-10 7S3.3 15.4 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
