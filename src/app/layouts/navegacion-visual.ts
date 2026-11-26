import { OpcionMenu } from '../core/menus';

/** Metadatos de presentación: las rutas y los permisos siguen definidos por MENUS. */
const ICONOS: Record<string, string> = {
  inicio: 'M3 10 12 3l9 7v10H3zM9 20v-7h6v7',
  mercados: 'M4 20V10m5 10V4m6 16v-8m5 8V7',
  operar: 'M4 7h16l-4-4M20 17H4l4 4',
  ordenes: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
  portafolio: 'M3 8h18v12H3zM8 8V4h8v4M3 13h18M10 13v3h4v-3',
  fondos: 'M3 6h18v14H3zM3 10h18M15 15h3',
  fondo: 'M3 6h18v14H3zM3 10h18M15 15h3',
  watchlist: 'm12 3 3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z',
  alertas: 'M18 8a6 6 0 0 0-12 0v7l-2 3h16l-2-3zM10 21h4',
  notificaciones: 'M18 8a6 6 0 0 0-12 0v7l-2 3h16l-2-3zM10 21h4',
  premium: 'm3 7 4 4 5-7 5 7 4-4-2 13H5z',
  reportes: 'M5 3h10l4 4v14H5zM14 3v5h5M8 17v-4m4 4v-6m4 6v-3',
  perfil: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3',
  miCuenta: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3',
  perfilPublico: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3',
  clientes:
    'M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M2 21v-4a5 5 0 0 1 10 0v4M15 4a3 3 0 0 1 0 6m0 4a5 5 0 0 1 7 5v2',
  usuarios:
    'M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M2 21v-4a5 5 0 0 1 10 0v4M15 4a3 3 0 0 1 0 6m0 4a5 5 0 0 1 7 5v2',
  miComisionista: 'M4 4h16v12H9l-5 4zM8 8h8M8 12h5',
  propuestas: 'M4 4h16v12H9l-5 4zM8 8h8M8 12h5',
  busqueda: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  comisiones: 'M12 3v18M17 7H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6',
  liquidaciones: 'M4 7h16l-4-4M20 17H4l4 4',
  porRevisar: 'M6 3h12v18H6zM9 12l2 2 4-5',
  alarmas: 'm12 3 10 18H2zM12 9v5m0 3v1',
  reglasAnomalia: 'm12 3 10 18H2zM12 9v5m0 3v1',
  integraciones: 'M8 3v5m8-5v5M5 8h14v4a7 7 0 0 1-14 0zM12 19v3',
};

export function gruposNavegacion(opciones: OpcionMenu[]) {
  const principales = new Set([
    'inicio',
    'mercados',
    'operar',
    'ordenes',
    'portafolio',
    'clientes',
    'usuarios',
    'dashboard',
    'busqueda',
  ]);
  const cuenta = new Set([
    'perfil',
    'miCuenta',
    'perfilPublico',
    'premium',
    'notificaciones',
    'miComisionista',
  ]);
  const grupos = ['principal', 'herramientas', 'cuenta'] as const;
  return grupos
    .map((id) => ({
      id,
      opciones: opciones
        .filter((o) => {
          const clave = o.texto.replace('menus.', '');
          return (
            (cuenta.has(clave)
              ? 'cuenta'
              : principales.has(clave)
                ? 'principal'
                : 'herramientas') === id
          );
        })
        .map((o) => ({
          ...o,
          icono: ICONOS[o.texto.replace('menus.', '')] ?? ICONOS['dashboard'],
        })),
    }))
    .filter((g) => g.opciones.length > 0);
}
