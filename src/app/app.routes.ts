import { Route, Routes } from '@angular/router';
import { requiereRol } from './core/guardas';
import { Rol } from './core/modelos';

// Rutas del inventario de pantallas (docs/frontend/inventario-pantallas.md). Las
// pantallas sin construir usan EnConstruccion con su ID, título y sprint; al
// implementarlas se cambia su loadComponent y se conserva la ruta. Los títulos son
// claves de traducción (i18n → titulos); TituloTraducido les agrega "· Acciones UD".

const enConstruccion = () => import('./paginas/en-construccion').then((m) => m.EnConstruccion);
const sistema = () => import('./paginas/sistema/pagina-sistema').then((m) => m.PaginaSistema);
const seguridad = () => import('./paginas/cuenta/seguridad').then((m) => m.Seguridad);

/** "Mi cuenta" de los roles internos: datos, contraseña y sesión (UI-INV-25 con datos). */
const miCuenta: Route = {
  path: 'perfil',
  title: 'titulos.miCuenta',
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
    title: titulo,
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
        title: 'titulos.marca',
        loadComponent: () =>
          import('./paginas/publico/inicio-publico').then((m) => m.InicioPublico),
      },
      {
        path: 'registro',
        title: 'titulos.registro',
        loadComponent: () => import('./paginas/publico/registro').then((m) => m.Registro),
      },
      {
        path: 'registro/verificar',
        title: 'titulos.verificarRegistro',
        loadComponent: () =>
          import('./paginas/publico/verificar-registro').then((m) => m.VerificarRegistro),
      },
      {
        path: 'registro/estado',
        title: 'titulos.estadoCuenta',
        loadComponent: () => import('./paginas/publico/estado-cuenta').then((m) => m.EstadoCuenta),
      },
      {
        path: 'login',
        title: 'titulos.login',
        loadComponent: () => import('./paginas/publico/login').then((m) => m.Login),
      },
      {
        path: 'login/mfa',
        title: 'titulos.mfa',
        loadComponent: () => import('./paginas/publico/mfa').then((m) => m.Mfa),
      },
      {
        path: 'recuperar',
        title: 'titulos.recuperar',
        loadComponent: () => import('./paginas/publico/recuperar').then((m) => m.Recuperar),
      },
    ],
  },

  // 3. Inversionista
  division('app', 'inversionista', [
    {
      path: 'inicio',
      title: 'titulos.inicio',
      loadComponent: () =>
        import('./paginas/inversionista/inicio').then((m) => m.InicioInversionista),
    },
    {
      path: 'mercados',
      title: 'titulos.mercados',
      loadComponent: () =>
        import('./paginas/inversionista/mercados').then((m) => m.MercadosInversionista),
    },
    {
      path: 'acciones/:ticker',
      title: 'titulos.accion',
      loadComponent: () =>
        import('./paginas/inversionista/accion-detalle').then((m) => m.AccionDetalle),
    },
    {
      path: 'operar',
      title: 'titulos.operar',
      loadComponent: () => import('./paginas/inversionista/operar').then((m) => m.Operar),
    },
    {
      path: 'operar/condicional',
      title: 'titulos.condicional',
      loadComponent: () =>
        import('./paginas/inversionista/orden-condicional').then((m) => m.OrdenCondicional),
    },
    {
      path: 'ordenes',
      title: 'titulos.ordenes',
      loadComponent: () => import('./paginas/inversionista/ordenes').then((m) => m.Ordenes),
    },
    {
      path: 'ordenes/revision',
      title: 'titulos.ordenesRevision',
      loadComponent: () =>
        import('./paginas/inversionista/ordenes-revision').then((m) => m.OrdenesRevision),
    },
    {
      path: 'ordenes/:id',
      title: 'titulos.orden',
      loadComponent: () =>
        import('./paginas/inversionista/orden-detalle').then((m) => m.OrdenDetalle),
    },
    {
      path: 'portafolio',
      title: 'titulos.portafolio',
      loadComponent: () => import('./paginas/inversionista/portafolio').then((m) => m.Portafolio),
    },
    {
      path: 'portafolio/pyg',
      title: 'titulos.pyg',
      loadComponent: () => import('./paginas/inversionista/pyg').then((m) => m.Pyg),
    },
    {
      path: 'fondos',
      title: 'titulos.fondos',
      loadComponent: () => import('./paginas/inversionista/fondos').then((m) => m.Fondos),
    },
    {
      path: 'fondos/depositar',
      title: 'titulos.depositar',
      data: { operacion: 'DEPOSITO' },
      loadComponent: () => import('./paginas/inversionista/fondos').then((m) => m.Fondos),
    },
    {
      path: 'fondos/retirar',
      title: 'titulos.retirar',
      data: { operacion: 'RETIRO' },
      loadComponent: () => import('./paginas/inversionista/fondos').then((m) => m.Fondos),
    },
    pantalla('premium', 'UI-INV-16', 'titulos.planes', 'S6'),
    pantalla('premium/exito', 'UI-INV-16', 'titulos.premiumExito', 'S6'),
    pantalla('premium/cancelado', 'UI-INV-16', 'titulos.premiumCancelado', 'S6'),
    {
      path: 'watchlist',
      title: 'titulos.watchlist',
      loadComponent: () =>
        import('./paginas/inversionista/watchlist').then((m) => m.WatchlistPagina),
    },
    {
      path: 'alertas',
      title: 'titulos.alertasPrecio',
      loadComponent: () => import('./paginas/inversionista/alertas').then((m) => m.Alertas),
    },
    {
      path: 'notificaciones',
      title: 'titulos.notificaciones',
      loadComponent: () =>
        import('./paginas/inversionista/notificaciones').then((m) => m.Notificaciones),
    },
    {
      path: 'reportes',
      title: 'titulos.reportes',
      loadComponent: () => import('./paginas/inversionista/reportes').then((m) => m.Reportes),
    },
    {
      path: 'perfil',
      title: 'titulos.perfil',
      loadComponent: () => import('./paginas/inversionista/perfil').then((m) => m.Perfil),
    },
    {
      path: 'perfil/datos-broker',
      title: 'titulos.datosBroker',
      loadComponent: () =>
        import('./paginas/inversionista/datos-broker').then((m) => m.DatosBroker),
    },
    {
      path: 'perfil/preferencias',
      title: 'titulos.preferencias',
      loadComponent: () =>
        import('./paginas/inversionista/preferencias').then((m) => m.Preferencias),
    },
    pantalla('perfil/inversion', 'UI-INV-24', 'titulos.perfilInversion'),
    {
      path: 'perfil/seguridad',
      title: 'titulos.seguridad',
      loadComponent: seguridad,
    },
    pantalla('perfil/suscripcion', 'UI-INV-17', 'titulos.suscripcion'),
    pantalla('comisionista', 'UI-INV-26', 'titulos.miComisionista', 'S7'),
    pantalla('comisionista/propuestas', 'UI-INV-27', 'titulos.propuestasRecibidas'),
  ]),

  // 4. Comisionista (escenario 6, sujeto a la decisión D3)
  division('asesor', 'comisionista', [
    pantalla('clientes', 'UI-COM-01', 'titulos.cartera', 'S7'),
    pantalla('clientes/:id', 'UI-COM-02', 'titulos.fichaCliente', 'S7'),
    pantalla('clientes/:id/operar', 'UI-COM-05', 'titulos.mandato'),
    pantalla('revision', 'UI-COM-03', 'titulos.porRevisar', 'S7'),
    pantalla('propuestas', 'UI-COM-04', 'titulos.propuestas'),
    pantalla('propuestas/nueva', 'UI-COM-04', 'titulos.nuevaPropuesta'),
    pantalla('comisiones', 'UI-COM-06', 'titulos.misComisiones'),
    miCuenta,
  ]),

  // 5. Administrador
  division('admin', 'administrador', [
    {
      path: 'inicio',
      title: 'titulos.panelAdmin',
      loadComponent: () =>
        import('./paginas/administrador/inicio').then((m) => m.InicioAdministrador),
    },
    {
      path: 'usuarios',
      title: 'titulos.usuarios',
      loadComponent: () =>
        import('./paginas/administrador/usuarios').then((m) => m.UsuariosAdministrador),
    },
    {
      path: 'usuarios/nuevo',
      title: 'titulos.nuevoUsuario',
      loadComponent: () =>
        import('./paginas/administrador/nuevo-usuario').then((m) => m.NuevoUsuario),
      data: { pagina: true },
    },
    // UI-ADM-03: horario semanal, feriados y contingencias de ms02 (AUD-170). La vista de
    // consulta (acciones habilitadas y calendario) reutiliza la pantalla del inversionista.
    {
      path: 'mercados/consulta',
      title: 'titulos.configMercados',
      data: { soloConsulta: true },
      loadComponent: () =>
        import('./paginas/inversionista/mercados').then((m) => m.MercadosInversionista),
    },
    ...['mercados', 'mercados/:codigo'].map((path): Route => ({
      path,
      title: 'titulos.configMercados',
      loadComponent: () =>
        import('./paginas/administrador/mercados-admin').then((m) => m.MercadosAdmin),
    })),
    {
      path: 'comisiones',
      title: 'titulos.parametrosComision',
      loadComponent: () =>
        import('./paginas/administrador/comisiones').then((m) => m.ComisionesAdmin),
    },
    pantalla('liquidaciones', 'UI-ADM-05', 'titulos.liquidaciones'),
    {
      path: 'notificaciones',
      title: 'titulos.plantillas',
      loadComponent: () =>
        import('./paginas/administrador/notificaciones-admin').then((m) => m.NotificacionesAdmin),
    },
    {
      path: 'alarmas',
      title: 'titulos.alarmas',
      loadComponent: () => import('./paginas/administrador/alarmas').then((m) => m.AlarmasTecnicas),
    },
    {
      path: 'integraciones',
      title: 'titulos.integraciones',
      loadComponent: () =>
        import('./paginas/administrador/integraciones').then((m) => m.Integraciones),
    },
    {
      path: 'reglas-anomalia',
      title: 'titulos.reglas',
      loadComponent: () =>
        import('./paginas/administrador/reglas-anomalia').then((m) => m.ReglasAnomalia),
    },
    miCuenta,
  ]),

  // 6. Oficial de cumplimiento
  division('cumplimiento', 'oficial', [
    {
      path: 'alertas',
      title: 'titulos.alertasCumplimiento',
      loadComponent: () =>
        import('./paginas/cumplimiento/alertas-cumplimiento').then((m) => m.AlertasCumplimiento),
    },
    {
      path: 'busqueda',
      title: 'titulos.busqueda',
      loadComponent: () =>
        import('./paginas/cumplimiento/busqueda').then((m) => m.BusquedaAuditoria),
    },
    pantalla('usuarios/:id', 'UI-OFC-03', 'titulos.fichaInvestigado', 'S6'),
    {
      path: 'ordenes/:ordenId',
      title: 'titulos.trazabilidad',
      loadComponent: () =>
        import('./paginas/cumplimiento/traza-orden').then((m) => m.TrazaOrdenPagina),
    },
    pantalla('reportes', 'UI-OFC-05', 'titulos.reportesAuditoria'),
    pantalla('notificaciones', 'UI-OFC-06', 'titulos.panelNotificaciones'),
    miCuenta,
  ]),

  // 7. Junta directiva
  division('junta', 'junta', [
    {
      path: 'dashboard',
      title: 'titulos.dashboard',
      loadComponent: () => import('./paginas/junta/dashboard').then((m) => m.DashboardJuntaPagina),
    },
    pantalla('reportes', 'UI-JUN-02', 'titulos.exportaciones'),
    miCuenta,
  ]),

  // 8. Sistema
  {
    path: '403',
    title: 'titulos.accesoDenegado',
    loadComponent: sistema,
    data: {
      codigo: '403',
      titulo: 'sistema.noAcceso.titulo',
      mensaje: 'sistema.noAcceso.mensaje',
    },
  },
  {
    path: 'sesion-expirada',
    title: 'titulos.sesionExpirada',
    loadComponent: sistema,
    data: {
      codigo: '401',
      titulo: 'sistema.expirada.titulo',
      mensaje: 'sistema.expirada.mensaje',
    },
  },
  {
    path: 'error',
    title: 'titulos.algoSalioMal',
    loadComponent: sistema,
    data: {
      codigo: '500',
      titulo: 'sistema.error.titulo',
      mensaje: 'sistema.error.mensaje',
    },
  },
  {
    path: 'cuenta-restringida',
    title: 'titulos.cuentaRestringida',
    loadComponent: sistema,
    data: {
      codigo: '!',
      titulo: 'sistema.restringida.titulo',
      mensaje: 'sistema.restringida.mensaje',
    },
  },
  {
    path: '**',
    title: 'titulos.noEncontrada',
    loadComponent: sistema,
    data: {
      codigo: '404',
      titulo: 'sistema.noEncontrada.titulo',
      mensaje: 'sistema.noEncontrada.mensaje',
    },
  },
];
