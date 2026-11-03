import { Rol } from './modelos';

export interface OpcionMenu {
  texto: string;
  ruta: string;
}

export interface MenuRol {
  /** Nombre del rol en el menú lateral. */
  nombre: string;
  opciones: OpcionMenu[];
  /** Hasta 5 rutas de la barra inferior en celular (RNF-08, 360 px). */
  movil: string[];
}

// Menú principal de cada rol (inventario de pantallas, §1). Solo incluye opciones
// con pantalla en el inventario: "Mandatos", "Investigaciones" y "Trazabilidad" aún
// no tienen una ruta propia. "Mi cuenta" de los roles internos es UI-INV-25 con sus datos.
export const MENUS: Record<Rol, MenuRol> = {
  inversionista: {
    nombre: 'Inversionista',
    opciones: [
      { texto: 'Inicio', ruta: '/app/inicio' },
      { texto: 'Mercados', ruta: '/app/mercados' },
      { texto: 'Operar', ruta: '/app/operar' },
      { texto: 'Órdenes', ruta: '/app/ordenes' },
      { texto: 'Portafolio', ruta: '/app/portafolio' },
      { texto: 'Fondos', ruta: '/app/fondos' },
      { texto: 'Premium', ruta: '/app/premium' },
      { texto: 'Reportes', ruta: '/app/reportes' },
      { texto: 'Notificaciones', ruta: '/app/notificaciones' },
      { texto: 'Perfil', ruta: '/app/perfil' },
    ],
    movil: ['/app/inicio', '/app/mercados', '/app/operar', '/app/ordenes', '/app/portafolio'],
  },
  comisionista: {
    nombre: 'Comisionista',
    opciones: [
      { texto: 'Clientes', ruta: '/asesor/clientes' },
      { texto: 'Por revisar', ruta: '/asesor/revision' },
      { texto: 'Propuestas', ruta: '/asesor/propuestas' },
      { texto: 'Comisiones', ruta: '/asesor/comisiones' },
      { texto: 'Mi cuenta', ruta: '/asesor/perfil' },
    ],
    movil: ['/asesor/clientes', '/asesor/revision', '/asesor/propuestas', '/asesor/comisiones'],
  },
  administrador: {
    nombre: 'Administrador',
    opciones: [
      { texto: 'Inicio', ruta: '/admin/inicio' },
      { texto: 'Usuarios', ruta: '/admin/usuarios' },
      { texto: 'Mercados', ruta: '/admin/mercados' },
      { texto: 'Comisiones', ruta: '/admin/comisiones' },
      { texto: 'Liquidaciones', ruta: '/admin/liquidaciones' },
      { texto: 'Notificaciones', ruta: '/admin/notificaciones' },
      { texto: 'Alarmas', ruta: '/admin/alarmas' },
      { texto: 'Integraciones', ruta: '/admin/integraciones' },
      { texto: 'Reglas de anomalía', ruta: '/admin/reglas-anomalia' },
      { texto: 'Mi cuenta', ruta: '/admin/perfil' },
    ],
    movil: ['/admin/inicio', '/admin/usuarios', '/admin/mercados', '/admin/alarmas'],
  },
  oficial: {
    nombre: 'Oficial de cumplimiento',
    opciones: [
      { texto: 'Alertas', ruta: '/cumplimiento/alertas' },
      { texto: 'Búsqueda', ruta: '/cumplimiento/busqueda' },
      { texto: 'Reportes', ruta: '/cumplimiento/reportes' },
      { texto: 'Notificaciones', ruta: '/cumplimiento/notificaciones' },
      { texto: 'Mi cuenta', ruta: '/cumplimiento/perfil' },
    ],
    movil: ['/cumplimiento/alertas', '/cumplimiento/busqueda', '/cumplimiento/reportes'],
  },
  junta: {
    nombre: 'Junta directiva',
    opciones: [
      { texto: 'Dashboard', ruta: '/junta/dashboard' },
      { texto: 'Reportes', ruta: '/junta/reportes' },
      { texto: 'Mi cuenta', ruta: '/junta/perfil' },
    ],
    movil: ['/junta/dashboard', '/junta/reportes'],
  },
};
