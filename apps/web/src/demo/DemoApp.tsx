import { useState } from 'react';
import { Workspace } from '../features/workspace/Workspace';
import type { CurrentUser } from '../types';
import { resetDemo } from './transport';

const user: CurrentUser = {
  sub: 'demo-support',
  email: 'soporte@example.invalid',
  roles: ['SUPPORT'],
  authzVersion: 1,
};

export function DemoApp() {
  const [signedIn, setSignedIn] = useState(false);
  if (signedIn) {
    return (
      <Workspace
        user={user}
        onLogout={() => {
          setSignedIn(false);
          return Promise.resolve();
        }}
      />
    );
  }
  return (
    <main className="auth-page">
      <DemoStory />
      <DemoAccess onEnter={() => setSignedIn(true)} />
    </main>
  );
}

function DemoStory() {
  return (
    <section className="auth-story" aria-labelledby="demo-title">
      <div className="brand brand--light">
        <img className="brand__mark" src={`${import.meta.env.BASE_URL}shield.svg`} alt="" />
        <span>Secure Service Desk</span>
      </div>
      <div className="auth-story__content">
        <p className="eyebrow eyebrow--light">DEMO PÚBLICA</p>
        <h1 id="demo-title">Tu mesa de servicio, de principio a fin.</h1>
        <p>Explora la cola de soporte, crea un ticket ficticio y sigue su estado.</p>
      </div>
    </section>
  );
}

function DemoAccess({ onEnter }: { onEnter: () => void }) {
  return (
    <section className="auth-panel" aria-labelledby="demo-login-title">
      <div className="auth-card">
        <h2 id="demo-login-title">Iniciar sesión en la demo</h2>
        <p className="muted">
          Acceso simulado como soporte. No pide contraseñas ni se conecta a un servidor.
        </p>
        <div className="auth-form">
          <label>
            Cuenta ficticia
            <input type="email" value={user.email} readOnly />
          </label>
          <button type="button" className="button button--primary button--wide" onClick={onEnter}>
            Entrar como soporte
          </button>
        </div>
        <p className="session-note">
          Usa solo datos ficticios. Tus cambios se guardan únicamente en este navegador si permite
          el almacenamiento local.
        </p>
        <DemoReset />
      </div>
    </section>
  );
}

function DemoReset() {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  return (
    <>
      {confirmReset ? (
        <div className="auth-form">
          <p>Se borrarán los cambios locales de esta demo. ¿Continuar?</p>
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              setResetMessage(
                resetDemo()
                  ? 'Demo restablecida.'
                  : 'Demo reiniciada en memoria; no se pudo borrar el almacenamiento local.',
              );
              setConfirmReset(false);
            }}
          >
            Confirmar restablecimiento
          </button>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => setConfirmReset(false)}
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="button button--ghost"
          onClick={() => {
            setConfirmReset(true);
            setResetMessage('');
          }}
        >
          Restablecer demo
        </button>
      )}
      {resetMessage && <p role="status">{resetMessage}</p>}
    </>
  );
}
