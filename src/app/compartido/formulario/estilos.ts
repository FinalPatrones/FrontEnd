/**
 * Estilos comunes de los controles de formulario (CMP-20). Usan los tokens de
 * styles.scss, así que siguen el tema claro u oscuro sin más.
 */
export const ESTILOS_CONTROL = `
  :host {
    display: block;
    min-width: 0;
  }
  .control {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 40px;
    padding: 0 12px;
    border: 1px solid var(--border-default);
    border-radius: 10px;
    background: var(--control-fondo, rgb(8 21 18 / 55%));
    color: var(--texto);
    font: inherit;
    text-align: left;
    transition:
      border-color 160ms ease,
      box-shadow 160ms ease,
      background 160ms ease;
  }
  .control:hover:not(.control--deshabilitado) {
    border-color: var(--border-active);
  }
  .control:focus-within,
  .control:focus-visible,
  .control--abierto {
    outline: none;
    border-color: var(--border-active);
    box-shadow: 0 0 0 3px var(--glow-green);
  }
  .control--invalido {
    border-color: var(--negativo);
  }
  .control--invalido:focus-within {
    box-shadow: 0 0 0 3px var(--negativo-fondo);
  }
  .control--deshabilitado {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .control input,
  .control textarea {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    padding: 8px 0;
  }
  .control input::placeholder,
  .control textarea::placeholder,
  .marcador {
    color: rgb(169 201 190 / 65%);
  }
  .adorno {
    color: var(--texto-suave);
    font-size: 0.875rem;
    white-space: nowrap;
  }
  .icono {
    flex: none;
    width: 18px;
    height: 18px;
    color: var(--texto-suave);
  }
  .disparador {
    cursor: pointer;
    justify-content: space-between;
  }
  .disparador .valor {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .contenedor {
    position: relative;
  }
  .emergente {
    position: absolute;
    z-index: 30;
    top: calc(100% + 6px);
    left: 0;
    min-width: 100%;
    max-height: 280px;
    overflow: auto;
    padding: 6px;
    border: 1px solid var(--border-default);
    border-radius: 12px;
    background: var(--emergente-fondo, #0f221c);
    box-shadow: 0 18px 40px rgb(0 0 0 / 35%);
  }
  /* Lista en la capa superior (directiva Flotante): top y left los pone la directiva. */
  .emergente--flotante {
    position: fixed;
    inset: auto;
    margin: 0;
    z-index: 1000;
    color: var(--texto);
  }
  .opcion {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--texto);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .opcion--activa {
    background: var(--superficie-suave);
  }
  .opcion--elegida {
    color: var(--primario);
    font-weight: 600;
  }
  .opcion[aria-disabled='true'] {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .opcion small {
    color: var(--texto-suave);
    font-weight: 400;
  }
  .oculto {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
