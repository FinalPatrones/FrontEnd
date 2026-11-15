export { AreaTexto } from './area-texto';
export { Campo, descritoPor } from './campo';
export { Casilla } from './casilla';
export { SelectorFecha, aIsoDia, deIsoDia } from './fecha';
export { SelectorFechaHora } from './fecha-hora';
export { SelectorHora, normalizarHora } from './hora';
export { Interruptor } from './interruptor';
export { Modal } from './modal';
export { Selector, type OpcionSelector } from './selector';
export { Texto, type TipoTexto } from './texto';

import { AreaTexto } from './area-texto';
import { Campo } from './campo';
import { Casilla } from './casilla';
import { SelectorFecha } from './fecha';
import { SelectorFechaHora } from './fecha-hora';
import { SelectorHora } from './hora';
import { Interruptor } from './interruptor';
import { Modal } from './modal';
import { Selector } from './selector';
import { Texto } from './texto';

/** Todos los controles para el `imports` de un componente. */
export const FORMULARIO = [
  AreaTexto,
  Campo,
  Casilla,
  Interruptor,
  Modal,
  Selector,
  SelectorFecha,
  SelectorFechaHora,
  SelectorHora,
  Texto,
] as const;
