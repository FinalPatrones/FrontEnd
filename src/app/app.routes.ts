import { Route, Routes } from '@angular/router';
import { requiereRol } from './core/guardas';
import { Rol } from './core/modelos';

// Rutas del inventario de pantallas (docs/frontend/inventario-pantallas.md). Las
// pantallas sin construir usan EnConstruccion con su ID, título y sprint; al
// implementarlas se cambia su loadComponent y se conserva la ruta.

const enConstruccion = () => import('./paginas/en-construccion').then((m) => m.EnConstruccion);
const sistema = () => import('./paginas/sistema/pagina-sistema').then((m) => m.PaginaSistema);
const seguridad = () => import('./paginas/cuenta/seguridad').then((m) => m.Seguridad);

/** "Mi cuenta" de los roles internos: datos, contraseña y sesión (UI-INV-25 con datos). */
const miCuenta: Route = {
  path: 'perfil',
  title: 'Mi cuenta · Acciones UD',
  loadComponent: seguridad,
  data: { conDatos: true },
};

function pantalla(
  path: string,
  ui: string,
  titulo: string,
  sprint?: string,
  extra: Partial<Route> = {},
): Route {
  return {
    path,
    title: `${titulo} · Acciones UD`,
    loadComponent: enConstruccion,
    data: { ui, titulo, sprint },
    ...extra,
  };
}

function division(path: string, rol: Rol, hijas: Routes): Route {
  return {
    path,
    loadComponent: () => import('./layouts/layout-rol').then((m) => m.LayoutRol),
    canActivate: [requiereRol(rol)],
    data: { rol },
    children: [...hijas, { path: '', pathMatch: 'full', redirectTo: hijas[0].path }],
  };
}

export const routes: Routes = [
  // 2. Pública (sin sesión)
  {
    path: '',
    loadComponent: () => import('./layouts/layout-publico').then((m) => m.LayoutPublico),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Acciones UD',
        loadComponent: () =>
          import('./paginas/publico/inicio-publico').then((m) => m.InicioPublico),
      },
      {
        path: 'registro',
        title: 'Crear cuenta · Acciones UD',
        loadComponent: () => import('./paginas/publico/registro').then((m) => m.Registro),
      },
      {
        path: 'registro/verificar',
        title: 'Verifica tu teléfono · Acciones UD',
        loadComponent: () =>
          import('./paginas/publico/verificar-registro').then((m) => m.VerificarRegistro),
      },
      {
        path: 'registro/estado',
        title: 'Estado de la cuenta en custodio · Acciones UD',
        loadComponent: () => import('./paginas/publico/estado-cuenta').then((m) => m.EstadoCuenta),
      },
      {
        path: 'login',
        title: 'Iniciar sesión · Acciones UD',
        loadComponent: () => import('./paginas/publico/login').then((m) => m.Login),
      },
      {
        path: 'login/mfa',
        title: 'Verificación · Acciones UD',
        loadComponent: () => import('./paginas/publico/mfa').then((m) => m.Mfa),
      },
      {
        path: 'recuperar',
        title: 'Recuperar contraseña · Acciones UD',
        loadComponent: () => import('./paginas/publico/recuperar').then((m) => m.Recuperar),
      },
    ],
  },

  // 3. Inversionista
  division('app', 'inversionista', [
    {
      path: 'inicio',
      title: 'Inicio · Acciones UD',
      loadComponent: () =>
        import('./paginas/inversionista/inicio').then((m) => m.InicioInversionista),
    },
    {
      path: 'mercados',
      title: 'Mercados y catálogo de acciones · Acciones UD',
      loadComponent: () =>
        import('./paginas/inversionista/mercados').then((m) => m.MercadosInversionista),
    },
    {
      path: 'acciones/:ticker',
      title: 'Detalle de la acción · Acciones UD',
      loadComponent: () =>
        import('./paginas/inversionista/accion-detalle').then((m) => m.AccionDetalle),
    },
    {
      path: 'operar',
      title: 'Operar · Acciones UD',
      loadComponent: () => import('./paginas/inversionista/operar').then((m) => m.Operar),
    },
    {
      path: 'operar/condicional',
      title: 'Orden condicional · Acciones UD',
      loadComponent: () =>
        import('./paginas/inversionista/orden-condicional').then((m) => m.OrdenCondicional),
    },
    {
      path: 'ordenes',
      title: 'Mis órdenes · Acciones UD',
      loadComponent: () => import('./paginas/inversionista/ordenes').then((m) => m.Ordenes),
    },
    pantalla('ordenes/revision', 'UI-INV-11', 'Órdenes en revisión', 'S6'),
    {
      path: 'ordenes/:id',
      title: 'Detalle de la orden · Acciones UD',
      loadComponent: () =>
        import('./paginas/inversionista/orden-detalle').then((m) => m.OrdenDetalle),
    },
    pantalla('portafolio', 'UI-INV-12', 'Portafolio', 'S4'),
    pantalla('portafolio/pyg', 'UI-INV-15', 'Ganancias y pérdidas'),
    pantalla('fondos', 'UI-INV-13', 'Saldo y movimientos', 'S4'),
    pantalla('fondos/depositar', 'UI-INV-14', 'Depositar fondos', 'S4'),
    pantalla('fondos/retirar', 'UI-INV-14', 'Retirar fondos', 'S4'),
    pantalla('premium', 'UI-INV-16', 'Planes y suscripción', 'S6'),
    pantalla('premium/exito', 'UI-INV-16', 'Activando tu suscripción', 'S6'),
    pantalla('premium/cancelado', 'UI-INV-16', 'Pago cancelado', 'S6'),
    pantalla('watchlist', 'UI-INV-18', 'Watchlist', 'S6'),
    pantalla('alertas', 'UI-INV-19', 'Alertas de precio', 'S6'),
    pantalla('notificaciones', 'UI-INV-20', 'Centro de notificaciones'),
    pantalla('reportes', 'UI-INV-21', 'Reportes', 'S6'),
    {
      path: 'perfil',
      title: 'Perfil · Acciones UD',
      loadComponent: () => import('./paginas/inversionista/perfil').then((m) => m.Perfil),
    },
    {
      path: 'perfil/preferencias',
      title: 'Preferencias · Acciones UD',
      loadComponent: () =>
        import('./paginas/inversionista/preferencias').then((m) => m.Preferencias),
    },
    pantalla('perfil/inversion', 'UI-INV-24', 'Perfil de inversión'),
    {
      path: 'perfil/seguridad',
      title: 'Seguridad y sesión · Acciones UD',
      loadComponent: seguridad,
    },
    pantalla('perfil/suscripcion', 'UI-INV-17', 'Gestionar suscripción'),
    pantalla('comisionista', 'UI-INV-26', 'Mi comisionista', 'S7'),
    pantalla('comisionista/propuestas', 'UI-INV-27', 'Propuestas recibidas'),
  ]),

  // 4. Comisionista (escenario 6, sujeto a la decisión D3)
  division('asesor', 'comisionista', [
    pantalla('clientes', 'UI-COM-01', 'Cartera de clientes', 'S7'),
    pantalla('clientes/:id', 'UI-COM-02', 'Ficha del cliente', 'S7'),
    pantalla('clientes/:id/operar', 'UI-COM-05', 'Operación por mandato'),
    pantalla('revision', 'UI-COM-03', 'Órdenes por revisar', 'S7'),
    pantalla('propuestas', 'UI-COM-04', 'Propuestas'),
    pantalla('propuestas/nueva', 'UI-COM-04', 'Nueva propuesta'),
    pantalla('comisiones', 'UI-COM-06', 'Mis comisiones y reportes'),
    miCuenta,
  ]),

  // 5. Administrador
  division('admin', 'administrador', [
    {
      path: 'inicio',
      title: 'Panel de administración · Acciones UD',
      loadComponent: () =>
        import('./paginas/administrador/inicio').then((m) => m.InicioAdministrador),
    },
    {
      path: 'usuarios',
      title: 'Usuarios internos y roles · Acciones UD',
      loadComponent: () =>
        import('./paginas/administrador/usuarios').then((m) => m.UsuariosAdministrador),
    },
    {
      path: 'usuarios/nuevo',
      title: 'Nuevo usuario interno · Acciones UD',
      loadComponent: () =>
        import('./paginas/administrador/nuevo-usuario').then((m) => m.NuevoUsuario),
      data: { pagina: true },
    },
    { path: 'mercados', pathMatch: 'full', redirectTo: 'mercados/NYSE' },
    pantalla('mercados/:codigo', 'UI-ADM-03', 'Configuración de mercados', 'S6'),
    pantalla('comisiones', 'UI-ADM-04', 'Parámetros de comisión'),
    pantalla('liquidaciones', 'UI-ADM-05', 'Liquidación de comisionistas'),
    pantalla('notificaciones', 'UI-ADM-06', 'Notificaciones y plantillas'),
    pantalla('alarmas', 'UI-ADM-07', 'Alarmas técnicas'),
    pantalla('integraciones', 'UI-ADM-08', 'Integraciones y salud'),
    pantalla('reglas-anomalia', 'UI-ADM-09', 'Reglas de anomalía', 'S6'),
    miCuenta,
  ]),

  // 6. Oficial de cumplimiento
  division('cumplimiento', 'oficial', [
    pantalla('alertas', 'UI-OFC-01', 'Alertas de cumplimiento', 'S6'),
    pantalla('busqueda', 'UI-OFC-02', 'Búsqueda de auditoría', 'S6'),
    pantalla('usuarios/:id', 'UI-OFC-03', 'Ficha del usuario investigado', 'S6'),
    pantalla('ordenes/:id', 'UI-OFC-04', 'Trazabilidad de una orden', 'S6'),
    pantalla('reportes', 'UI-OFC-05', 'Reportes de auditoría'),
    pantalla('notificaciones', 'UI-OFC-06', 'Panel de notificaciones'),
    miCuenta,
  ]),

  // 7. Junta directiva
  division('junta', 'junta', [
    pantalla('dashboard', 'UI-JUN-01', 'Dashboard ejecutivo', 'S6'),
    pantalla('reportes', 'UI-JUN-02', 'Exportaciones'),
    miCuenta,
  ]),

  // 8. Sistema
  {
    path: '403',
    title: 'Acceso denegado · Acciones UD',
    loadComponent: sistema,
    data: {
      codigo: '403',
      titulo: 'No tienes acceso a esta sección',
      mensaje:
        'Tu rol no permite ver esta página. Si crees que es un error, contacta al administrador.',
    },
  },
  {
    path: 'sesion-expirada',
    title: 'Sesión expirada · Acciones UD',
    loadComponent: sistema,
    data: {
      codigo: '401',
      titulo: 'Tu sesión expiró',
      mensaje:
        'Por seguridad cerramos tu sesión. Inicia sesión de nuevo para continuar donde estabas.',
    },
  },
  {
    path: 'error',
    title: 'Algo salió mal · Acciones UD',
    loadComponent: sistema,
    data: {
      codigo: '500',
      titulo: 'Algo salió mal',
      mensaje: 'Un servicio no respondió. Intenta de nuevo en unos minutos.',
    },
  },
  {
    path: 'cuenta-restringida',
    title: 'Cuenta restringida · Acciones UD',
    loadComponent: sistema,
    data: {
      codigo: '!',
      titulo: 'Tu cuenta tiene operaciones restringidas',
      mensaje:
        'Puedes consultar tu portafolio y tus órdenes, pero no operar mientras cumplimiento revisa tu actividad.',
    },
  },
  {
    path: '**',
    title: 'Página no encontrada · Acciones UD',
    loadComponent: sistema,
    data: {
      codigo: '404',
      titulo: 'No encontramos esta página',
      mensaje: 'La dirección no existe o cambió.',
    },
  },
];
