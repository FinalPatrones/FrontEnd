import { Rol } from './modelos';

export interface OpcionMenu {
  /** Clave de traducción (i18n/es.ts → menus). */
  texto: string;
  ruta: string;
}

/** El nombre de cada rol se traduce con la clave roles.<rol>. */
export interface MenuRol {
  opciones: OpcionMenu[];
  /** Hasta 5 rutas de la barra inferior en celular (RNF-08, 360 px). */
  movil: string[];
}

// Menú principal de cada rol (inventario de pantallas, §1). Solo incluye opciones
// con pantalla en el inventario: "Mandatos", "Investigaciones" y "Trazabilidad" aún
// no tienen una ruta propia. "Mi cuenta" de los roles internos es UI-INV-25 con sus datos.
export const MENUS: Record<Rol, MenuRol> = {
  inversionista: {
    opciones: [
      { texto: 'menus.inicio', ruta: '/app/inicio' },
      { texto: 'menus.mercados', ruta: '/app/mercados' },
      { texto: 'menus.operar', ruta: '/app/operar' },
      { texto: 'menus.ordenes', ruta: '/app/ordenes' },
      { texto: 'menus.portafolio', ruta: '/app/portafolio' },
      { texto: 'menus.fondos', ruta: '/app/fondos' },
      { texto: 'menus.watchlist', ruta: '/app/watchlist' },
      { texto: 'menus.alertas', ruta: '/app/alertas' },
      { texto: 'menus.premium', ruta: '/app/premium' },
      { texto: 'menus.reportes', ruta: '/app/reportes' },
      { texto: 'menus.notificaciones', ruta: '/app/notificaciones' },
      { texto: 'menus.miComisionista', ruta: '/app/comisionista' },
      { texto: 'menus.perfil', ruta: '/app/perfil' },
    ],
    movil: ['/app/inicio', '/app/mercados', '/app/operar', '/app/ordenes', '/app/portafolio'],
  },
  comisionista: {
    opciones: [
      { texto: 'menus.clientes', ruta: '/asesor/clientes' },
      { texto: 'menus.porRevisar', ruta: '/asesor/revision' },
      { texto: 'menus.propuestas', ruta: '/asesor/propuestas' },
      { texto: 'menus.comisiones', ruta: '/asesor/comisiones' },
      { texto: 'menus.misLiquidaciones', ruta: '/asesor/liquidaciones' },
      { texto: 'menus.perfilPublico', ruta: '/asesor/perfil-publico' },
      { texto: 'menus.miCuenta', ruta: '/asesor/perfil' },
    ],
    movil: ['/asesor/clientes', '/asesor/revision', '/asesor/propuestas', '/asesor/comisiones'],
  },
  administrador: {
    opciones: [
      { texto: 'menus.inicio', ruta: '/admin/inicio' },
      { texto: 'menus.usuarios', ruta: '/admin/usuarios' },
      { texto: 'menus.mercados', ruta: '/admin/mercados' },
      { texto: 'menus.comisiones', ruta: '/admin/comisiones' },
      { texto: 'menus.fondo', ruta: '/admin/fondo' },
      { texto: 'menus.liquidaciones', ruta: '/admin/liquidaciones' },
      { texto: 'menus.notificaciones', ruta: '/admin/notificaciones' },
      { texto: 'menus.alarmas', ruta: '/admin/alarmas' },
      { texto: 'menus.integraciones', ruta: '/admin/integraciones' },
      { texto: 'menus.reglasAnomalia', ruta: '/admin/reglas-anomalia' },
      { texto: 'menus.casosFraude', ruta: '/admin/casos-fraude' },
      { texto: 'menus.miCuenta', ruta: '/admin/perfil' },
    ],
    movil: ['/admin/inicio', '/admin/usuarios', '/admin/mercados', '/admin/alarmas'],
  },
  oficial: {
    opciones: [
      { texto: 'menus.alertas', ruta: '/cumplimiento/alertas' },
      { texto: 'menus.casosFraude', ruta: '/cumplimiento/casos-fraude' },
      { texto: 'menus.busqueda', ruta: '/cumplimiento/busqueda' },
      { texto: 'menus.reportes', ruta: '/cumplimiento/reportes' },
      { texto: 'menus.notificaciones', ruta: '/cumplimiento/notificaciones' },
      { texto: 'menus.miCuenta', ruta: '/cumplimiento/perfil' },
    ],
    movil: ['/cumplimiento/alertas', '/cumplimiento/casos-fraude', '/cumplimiento/busqueda'],
  },
  junta: {
    opciones: [
      { texto: 'menus.dashboard', ruta: '/junta/dashboard' },
      { texto: 'menus.fondo', ruta: '/junta/fondo' },
      { texto: 'menus.reportes', ruta: '/junta/reportes' },
      { texto: 'menus.casosFraude', ruta: '/junta/casos-fraude' },
      { texto: 'menus.miCuenta', ruta: '/junta/perfil' },
    ],
    movil: ['/junta/dashboard', '/junta/fondo', '/junta/reportes'],
  },
};
