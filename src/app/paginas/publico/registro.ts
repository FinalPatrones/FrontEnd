import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe } from '@jsverse/transloco';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CampoTelefono, telefonoValido } from '../../compartido/campo-telefono';
import { Revelar } from '../../compartido/efectos';
import {
  Autenticacion,
  DatosRegistro,
  NivelExperiencia,
  OrigenFondos,
  TipoDocumento,
  errorDeAutenticacion,
} from '../../core/autenticacion';
import {
  DECLARACIONES,
  Declaracion,
  MERCADOS,
  NIVELES_EXPERIENCIA,
  ORIGENES_FONDOS,
  PAISES,
  SECTORES,
  TIPOS_DOCUMENTO,
  URL_ACUERDO_CLIENTE,
  URL_POLITICA_DATOS,
} from '../../core/catalogos-registro';
import { IdPlan, PLANES_VALIDOS, guardarPlanPendiente } from '../../core/suscripciones';
import { CODIGO_POSTAL, DOCUMENTO, esCorreo, esMayorDeEdad } from '../../core/validacion';

/** Plan elegido en el registro: básico, o Premium que se paga tras iniciar sesión. */
type PlanRegistro = 'basico' | IdPlan;
const PLANES_REGISTRO: { id: PlanRegistro; clave: string }[] = [
  { id: 'basico', clave: 'basico' },
  { id: 'plan_mensual', clave: 'mensual' },
  { id: 'plan_anual', clave: 'anual' },
];

export { esMayorDeEdad } from '../../core/validacion';

/** Las mismas reglas que valida ms01 (SolicitudRegistroDto); el celular, telefonoValido. */
const CONTRASENA = /^(?=.*[A-Za-z])(?=.*\d).{10,72}$/;

/** Claves de registro.pasos.<paso>. */
const PASOS = ['cuenta', 'identidad', 'perfil', 'acuerdo'] as const;

/**
 * Paso de cada campo. Las llaves son las rutas que devuelve ms01 en el 400
 * (`identificacion.fechaNacimiento`), así un error del servidor cae en su campo.
 */
const PASO_DE: Record<string, number> = {
  nombre: 0,
  apellido: 0,
  correo: 0,
  telefono: 0,
  contrasena: 0,
  confirmacion: 0,
  identificacion: 1,
  direccion: 1,
  origenFondos: 2,
  declaraciones: 2,
  perfil: 2,
  aceptaAcuerdoCliente: 3,
  autorizaTratamientoDatos: 3,
};
function pasoDe(campo: string): number {
  return PASO_DE[campo.split('.')[0].replace(/\[\d+\]$/, '')] ?? 0;
}

/**
 * UI-PUB-02 · Registro por pasos contra POST /api/auth/registro (ms01, 27-oct):
 * datos de la cuenta, los que exige el bróker para abrirla (identificación,
 * dirección, origen de fondos, declaraciones, acuerdo de cliente) y el perfil con
 * intereses. Al crearla se pasa a UI-PUB-03 para verificar el teléfono. Nada se
 * guarda en el almacenamiento del navegador: los datos viven solo en memoria. La
 * excepción es el plan Premium elegido (no es sensible), que se paga después de
 * iniciar sesión.
 */
@Component({
  selector: 'aud-registro',
  imports: [CampoTelefono, FormsModule, OpcionesPipe, Revelar, RouterLink, Selector, TranslocoPipe],
  template: `
    <div class="logo-centro">
      <img
        class="logo-img"
        src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
        alt="Acciones UD"
      />
    </div>
    <section class="tarjeta formulario formulario--ancho" audRevelar>
      <h1>{{ 'registro.titulo' | transloco }}</h1>
      <ol class="pasos" [attr.aria-label]="'registro.pasosAria' | transloco">
        @for (p of pasos; track p; let i = $index) {
          <li [class.actual]="i === paso()" [class.hecho]="i < paso()">
            <span class="numero">{{ i + 1 }}</span> {{ 'registro.pasos.' + p | transloco }}
          </li>
        }
      </ol>
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
      }
      <form (ngSubmit)="avanzar()" novalidate>
        @switch (paso()) {
          @case (0) {
            <div class="fila">
              <label>
                <span class="etiqueta">{{ 'registro.nombre' | transloco }}</span>
                <input
                  name="nombre"
                  [(ngModel)]="nombre"
                  maxlength="80"
                  autocomplete="given-name"
                  [class.invalido]="mostrar('nombre')"
                />
                @if (mostrar('nombre')) {
                  <span class="error-campo">{{ mensaje('nombre') | transloco }}</span>
                }
              </label>
              <label>
                <span class="etiqueta">{{ 'registro.apellido' | transloco }}</span>
                <input
                  name="apellido"
                  [(ngModel)]="apellido"
                  maxlength="80"
                  autocomplete="family-name"
                  [class.invalido]="mostrar('apellido')"
                />
                @if (mostrar('apellido')) {
                  <span class="error-campo">{{ mensaje('apellido') | transloco }}</span>
                }
              </label>
            </div>
            <label>
              <span class="etiqueta">{{ 'registro.correo' | transloco }}</span>
              <input
                name="correo"
                type="email"
                [(ngModel)]="correo"
                maxlength="254"
                autocomplete="email"
                [class.invalido]="mostrar('correo')"
              />
              @if (mostrar('correo')) {
                <span class="error-campo">{{ mensaje('correo') | transloco }}</span>
              }
            </label>
            <div class="grupo-campo" role="group" aria-labelledby="etiqueta-celular">
              <span class="etiqueta" id="etiqueta-celular">{{
                'registro.celular' | transloco
              }}</span>
              <aud-campo-telefono [(valor)]="telefono" [invalido]="mostrar('telefono')" />
              <span class="texto-suave">{{ 'registro.celularAyuda' | transloco }}</span>
              @if (mostrar('telefono')) {
                <span class="error-campo">{{ mensaje('telefono') | transloco }}</span>
              }
            </div>
            <label>
              <span class="etiqueta">{{ 'registro.contrasena' | transloco }}</span>
              <input
                name="contrasena"
                type="password"
                [(ngModel)]="contrasena"
                autocomplete="new-password"
                [class.invalido]="mostrar('contrasena')"
              />
              <span class="texto-suave">{{ 'registro.contrasenaAyuda' | transloco }}</span>
              @if (mostrar('contrasena')) {
                <span class="error-campo">{{ mensaje('contrasena') | transloco }}</span>
              }
            </label>
            <label>
              <span class="etiqueta">{{ 'registro.confirmar' | transloco }}</span>
              <input
                name="confirmacion"
                type="password"
                [(ngModel)]="confirmacion"
                autocomplete="new-password"
                [class.invalido]="mostrar('confirmacion')"
              />
              @if (mostrar('confirmacion')) {
                <span class="error-campo">{{ mensaje('confirmacion') | transloco }}</span>
              }
            </label>
          }
          @case (1) {
            <p class="texto-suave">
              {{ 'registro.identidadAyuda' | transloco }}
            </p>
            <div class="fila">
              <label>
                <span class="etiqueta">{{ 'registro.tipoDocumento' | transloco }}</span>
                <aud-selector
                  name="tipoDocumento"
                  [opciones]="tiposDocumento | opciones"
                  [valor]="tipoDocumento()"
                  (valorChange)="tipoDocumento.set($event ?? tipoDocumento())"
                />
              </label>
              <label>
                <span class="etiqueta">{{ 'registro.numeroDocumento' | transloco }}</span>
                <input
                  name="numeroDocumento"
                  [(ngModel)]="numeroDocumento"
                  maxlength="20"
                  autocomplete="off"
                  [class.invalido]="mostrar('identificacion.numeroDocumento')"
                />
                @if (mostrar('identificacion.numeroDocumento')) {
                  <span class="error-campo">{{
                    mensaje('identificacion.numeroDocumento') | transloco
                  }}</span>
                }
              </label>
            </div>
            <label>
              <span class="etiqueta">{{ 'registro.fechaNacimiento' | transloco }}</span>
              <input
                name="fechaNacimiento"
                type="date"
                [(ngModel)]="fechaNacimiento"
                autocomplete="bday"
                [class.invalido]="mostrar('identificacion.fechaNacimiento')"
              />
              @if (mostrar('identificacion.fechaNacimiento')) {
                <span class="error-campo">{{
                  mensaje('identificacion.fechaNacimiento') | transloco
                }}</span>
              }
            </label>
            <div class="fila fila--tres">
              <label>
                <span class="etiqueta">{{ 'registro.paisCiudadania' | transloco }}</span>
                <aud-selector
                  name="paisCiudadania"
                  [opciones]="paises | opciones"
                  [valor]="paisCiudadania()"
                  (valorChange)="paisCiudadania.set($event ?? paisCiudadania())"
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
              </label>
              <label>
                <span class="etiqueta">{{ 'registro.paisNacimiento' | transloco }}</span>
                <aud-selector
                  name="paisNacimiento"
                  [opciones]="paises | opciones"
                  [valor]="paisNacimiento()"
                  (valorChange)="paisNacimiento.set($event ?? paisNacimiento())"
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
              </label>
              <label>
                <span class="etiqueta">{{ 'registro.residenciaFiscal' | transloco }}</span>
                <aud-selector
                  name="paisResidenciaFiscal"
                  [opciones]="paises | opciones"
                  [valor]="paisResidenciaFiscal()"
                  (valorChange)="paisResidenciaFiscal.set($event ?? paisResidenciaFiscal())"
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
              </label>
            </div>
            <label>
              <span class="etiqueta">{{ 'registro.direccion' | transloco }}</span>
              <input
                name="linea"
                [(ngModel)]="linea"
                maxlength="120"
                autocomplete="street-address"
                [placeholder]="'registro.direccionEjemplo' | transloco"
                [class.invalido]="mostrar('direccion.linea')"
              />
              @if (mostrar('direccion.linea')) {
                <span class="error-campo">{{ mensaje('direccion.linea') | transloco }}</span>
              }
            </label>
            <div class="fila">
              <label>
                <span class="etiqueta">{{ 'registro.ciudad' | transloco }}</span>
                <input
                  name="ciudad"
                  [(ngModel)]="ciudad"
                  maxlength="80"
                  autocomplete="address-level2"
                  [class.invalido]="mostrar('direccion.ciudad')"
                />
                @if (mostrar('direccion.ciudad')) {
                  <span class="error-campo">{{ mensaje('direccion.ciudad') | transloco }}</span>
                }
              </label>
              <label>
                <span class="etiqueta">{{ 'registro.departamento' | transloco }}</span>
                <input
                  name="departamento"
                  [(ngModel)]="departamento"
                  maxlength="80"
                  autocomplete="address-level1"
                  [class.invalido]="mostrar('direccion.departamento')"
                />
                @if (mostrar('direccion.departamento')) {
                  <span class="error-campo">{{
                    mensaje('direccion.departamento') | transloco
                  }}</span>
                }
              </label>
            </div>
            <div class="fila">
              <label>
                <span class="etiqueta">{{ 'registro.codigoPostal' | transloco }}</span>
                <input
                  name="codigoPostal"
                  [(ngModel)]="codigoPostal"
                  maxlength="12"
                  autocomplete="postal-code"
                  [class.invalido]="mostrar('direccion.codigoPostal')"
                />
                @if (mostrar('direccion.codigoPostal')) {
                  <span class="error-campo">{{
                    mensaje('direccion.codigoPostal') | transloco
                  }}</span>
                }
              </label>
              <label>
                <span class="etiqueta">{{ 'registro.paisResidencia' | transloco }}</span>
                <aud-selector
                  name="pais"
                  [opciones]="paises | opciones"
                  [valor]="pais()"
                  (valorChange)="pais.set($event ?? pais())"
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
              </label>
            </div>
          }
          @case (2) {
            <fieldset>
              <legend class="etiqueta">{{ 'registro.origenFondos' | transloco }}</legend>
              @for (o of origenes; track o.codigo) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [name]="'origen-' + o.codigo"
                    [checked]="origenFondos().includes(o.codigo)"
                    (change)="alternar(origenFondos, o.codigo)"
                  />
                  {{ o.nombre | transloco }}
                </label>
              }
              @if (mostrar('origenFondos')) {
                <span class="error-campo">{{ mensaje('origenFondos') | transloco }}</span>
              }
            </fieldset>
            <fieldset>
              <legend class="etiqueta">{{ 'registro.declaraciones' | transloco }}</legend>
              @for (d of declaraciones; track d.clave) {
                <div class="declaracion">
                  <span>{{ d.pregunta | transloco }}</span>
                  <span class="texto-suave">{{ d.ayuda | transloco }}</span>
                  <div class="opciones">
                    <label class="casilla">
                      <input
                        type="radio"
                        [name]="'declaracion-' + d.clave"
                        [checked]="respuestas()[d.clave] === true"
                        (change)="responder(d.clave, true)"
                      />
                      {{ 'registro.si' | transloco }}
                    </label>
                    <label class="casilla">
                      <input
                        type="radio"
                        [name]="'declaracion-' + d.clave"
                        [checked]="respuestas()[d.clave] === false"
                        (change)="responder(d.clave, false)"
                      />
                      {{ 'registro.no' | transloco }}
                    </label>
                  </div>
                  @if (mostrar('declaraciones.' + d.clave)) {
                    <span class="error-campo">{{
                      mensaje('declaraciones.' + d.clave) | transloco
                    }}</span>
                  }
                </div>
              }
            </fieldset>
            <label>
              <span class="etiqueta">{{ 'registro.experiencia' | transloco }}</span>
              <aud-selector
                name="nivelExperiencia"
                [opciones]="niveles | opciones"
                [valor]="nivelExperiencia()"
                (valorChange)="nivelExperiencia.set($event ?? nivelExperiencia())"
              />
            </label>
            <fieldset>
              <legend class="etiqueta">{{ 'registro.sectores' | transloco }}</legend>
              <span class="texto-suave">{{ 'registro.sectoresAyuda' | transloco }}</span>
              <div class="opciones opciones--rejilla">
                @for (s of sectores; track s.codigo) {
                  <label class="casilla">
                    <input
                      type="checkbox"
                      [name]="'sector-' + s.codigo"
                      [checked]="interesesSector().includes(s.codigo)"
                      (change)="alternar(interesesSector, s.codigo)"
                    />
                    {{ s.nombre | transloco }}
                  </label>
                }
              </div>
              @if (mostrar('perfil.interesesSector')) {
                <span class="error-campo">{{ mensaje('perfil.interesesSector') | transloco }}</span>
              }
            </fieldset>
            <fieldset>
              <legend class="etiqueta">{{ 'registro.mercados' | transloco }}</legend>
              <div class="opciones">
                @for (m of mercados; track m.codigo) {
                  <label class="casilla">
                    <input
                      type="checkbox"
                      [name]="'mercado-' + m.codigo"
                      [checked]="interesesMercado().includes(m.codigo)"
                      (change)="alternar(interesesMercado, m.codigo)"
                    />
                    {{ m.nombre | transloco }}
                  </label>
                }
              </div>
            </fieldset>
          }
          @case (3) {
            <fieldset class="plan-registro">
              <legend class="etiqueta">{{ 'registro.plan.titulo' | transloco }}</legend>
              <span class="texto-suave">{{ 'registro.plan.ayuda' | transloco }}</span>
              <div class="opciones-plan">
                @for (p of planesRegistro; track p.id) {
                  <label class="opcion-plan" [class.elegida]="plan() === p.id">
                    <input
                      type="radio"
                      name="plan"
                      [value]="p.id"
                      [checked]="plan() === p.id"
                      (change)="plan.set(p.id)"
                    />
                    <span class="nombre-plan">{{ 'registro.plan.' + p.clave | transloco }}</span>
                    <span class="texto-suave">{{
                      'registro.plan.' + p.clave + 'Precio' | transloco
                    }}</span>
                  </label>
                }
              </div>
              @if (plan() !== 'basico') {
                <span class="texto-suave" data-prueba="aviso-plan">{{
                  'registro.plan.despues' | transloco
                }}</span>
              }
            </fieldset>
            <p>
              {{ 'registro.acuerdoA' | transloco }}
              <a [href]="urlAcuerdo" target="_blank" rel="noopener">{{
                'registro.acuerdoEnlace' | transloco
              }}</a
              >{{ 'registro.acuerdoB' | transloco }}
            </p>
            <label class="casilla">
              <input name="aceptaAcuerdoCliente" type="checkbox" [(ngModel)]="aceptaAcuerdo" />
              {{ 'registro.acepto' | transloco }}
            </label>
            @if (mostrar('aceptaAcuerdoCliente')) {
              <span class="error-campo">{{ mensaje('aceptaAcuerdoCliente') | transloco }}</span>
            }
            <div class="autorizacion-datos">
              <label class="casilla">
                <input
                  name="autorizaTratamientoDatos"
                  type="checkbox"
                  [(ngModel)]="autorizaTratamientoDatos"
                />
                <span>{{ 'registro.autorizacionDatos' | transloco }}</span>
              </label>

              <a [href]="urlPoliticaDatos" target="_blank" rel="noopener noreferrer">
                {{ 'registro.consultarPoliticaDatos' | transloco }}
              </a>

              <span class="texto-suave">
                {{ 'registro.avisoPoliticaPendiente' | transloco }}
              </span>

              @if (mostrar('autorizaTratamientoDatos')) {
                <span class="error-campo">
                  {{ mensaje('autorizaTratamientoDatos') | transloco }}
                </span>
              }
            </div>
          }
        }
        <div class="acciones">
          @if (paso() > 0) {
            <button class="boton" type="button" (click)="volver()" [disabled]="enviando()">
              {{ 'registro.atras' | transloco }}
            </button>
          }
          <button class="boton boton--primario" type="submit" [disabled]="enviando()">
            @if (paso() < ultimo) {
              {{ 'registro.continuar' | transloco }}
            } @else {
              {{ (enviando() ? 'registro.creando' : 'registro.titulo') | transloco }}
            }
          </button>
        </div>
      </form>
      <p class="texto-suave">
        {{ 'registro.yaTienes' | transloco }}
        <a routerLink="/login">{{ 'registro.iniciaSesion' | transloco }}</a>
      </p>
    </section>
  `,
  styles: [
    `
      .logo-centro {
        display: flex;
        justify-content: center;
        margin: 24px auto 0;
        max-width: 720px;
      }
      .logo-img {
        height: 56px;
        width: auto;
        display: block;
      }
      .autorizacion-datos {
        display: grid;
        gap: 8px;
        margin-top: 16px;
        padding-top: 16px;
        border-top: 1px solid var(--borde);
      }
      .plan-registro {
        display: grid;
        gap: 8px;
        margin: 0 0 16px;
        padding: 0 0 16px;
        border: 0;
        border-bottom: 1px solid var(--borde);
      }
      .opciones-plan {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 10px;
      }
      .opcion-plan {
        position: relative;
        display: grid;
        gap: 2px;
        padding: 10px 12px;
        border: 1px solid var(--border-default);
        border-radius: var(--radio);
        cursor: pointer;
      }
      .opcion-plan input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .opcion-plan.elegida {
        border-color: var(--border-active);
        box-shadow: 0 0 0 3px var(--glow-green);
      }
      .opcion-plan:focus-within {
        outline: 2px solid var(--primario);
        outline-offset: 2px;
      }
      .nombre-plan {
        font-weight: 600;
      }
      .autorizacion-datos a {
        color: var(--secundario);
        font-weight: 600;
      }
    `,
  ],
})
export class Registro {
  private readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly pasos = PASOS;
  protected readonly planesRegistro = PLANES_REGISTRO;
  protected readonly ultimo = PASOS.length - 1;
  protected readonly tiposDocumento = TIPOS_DOCUMENTO;
  protected readonly paises = PAISES;
  protected readonly origenes = ORIGENES_FONDOS;
  protected readonly declaraciones = DECLARACIONES;
  protected readonly niveles = NIVELES_EXPERIENCIA;
  protected readonly sectores = SECTORES;
  protected readonly mercados = MERCADOS;
  protected readonly urlAcuerdo = URL_ACUERDO_CLIENTE;
  protected readonly urlPoliticaDatos = URL_POLITICA_DATOS;

  protected readonly paso = signal(0);

  // Paso 1 · cuenta
  protected readonly nombre = signal('');
  protected readonly apellido = signal('');
  protected readonly correo = signal('');
  protected readonly telefono = signal('');
  protected readonly contrasena = signal('');
  protected readonly confirmacion = signal('');
  // Paso 2 · identidad y dirección
  protected readonly tipoDocumento = signal<TipoDocumento>('CC');
  protected readonly numeroDocumento = signal('');
  protected readonly fechaNacimiento = signal('');
  protected readonly paisCiudadania = signal('COL');
  protected readonly paisNacimiento = signal('COL');
  protected readonly paisResidenciaFiscal = signal('COL');
  protected readonly linea = signal('');
  protected readonly ciudad = signal('');
  protected readonly departamento = signal('');
  protected readonly codigoPostal = signal('');
  protected readonly pais = signal('COL');
  // Paso 3 · perfil financiero e intereses
  protected readonly origenFondos = signal<OrigenFondos[]>([]);
  /** null = sin responder: ms01 no acepta que falte una declaración. */
  protected readonly respuestas = signal<Record<Declaracion, boolean | null>>({
    personaControl: null,
    afiliadoBolsaFinra: null,
    politicamenteExpuesto: null,
    familiarExpuesto: null,
  });
  protected readonly nivelExperiencia = signal<NivelExperiencia>('PRINCIPIANTE');
  protected readonly interesesSector = signal<string[]>([]);
  protected readonly interesesMercado = signal<string[]>([]);
  // Paso 4 · acuerdos y autorización de tratamiento de datos
  protected readonly aceptaAcuerdo = signal(false);
  protected readonly autorizaTratamientoDatos = signal(false);
  /** Desde los planes de la landing llega ?plan=plan_mensual|plan_anual. */
  protected readonly plan = signal<PlanRegistro>(this.planInicial());

  protected readonly enviando = signal(false);
  /** Pasos en los que ya se intentó continuar: solo ahí se muestran los errores locales. */
  private readonly intentados = signal<ReadonlySet<number>>(new Set());
  protected readonly error = signal<string | null>(null);
  /** Errores por campo que devolvió ms01 (400), con la ruta como llave. */
  private readonly errorServidor = signal<Record<string, string>>({});

  /** Validación local, con los mismos criterios que ms01. */
  /** Validación local, con los mismos criterios que ms01. */
  private readonly errores = computed<Record<string, string>>(() => {
    const e: Record<string, string> = {};

    if (!this.nombre().trim()) e['nombre'] = 'registro.err.nombre';
    if (!this.apellido().trim()) e['apellido'] = 'registro.err.apellido';
    if (!esCorreo(this.correo().trim())) e['correo'] = 'registro.err.correo';
    if (!telefonoValido(this.telefono())) e['telefono'] = 'registro.err.telefono';
    if (!CONTRASENA.test(this.contrasena())) e['contrasena'] = 'registro.err.contrasena';
    if (this.confirmacion() !== this.contrasena()) e['confirmacion'] = 'registro.err.confirmacion';

    if (!DOCUMENTO.test(this.numeroDocumento().trim()))
      e['identificacion.numeroDocumento'] = 'registro.err.documento';

    if (!this.fechaNacimiento()) {
      e['identificacion.fechaNacimiento'] = 'registro.err.nacimiento';
    } else if (!esMayorDeEdad(this.fechaNacimiento())) {
      e['identificacion.fechaNacimiento'] = 'registro.err.edad';
    }

    if (!this.linea().trim()) e['direccion.linea'] = 'registro.err.direccion';
    if (!this.ciudad().trim()) e['direccion.ciudad'] = 'registro.err.ciudad';
    if (!this.departamento().trim()) e['direccion.departamento'] = 'registro.err.departamento';

    if (!CODIGO_POSTAL.test(this.codigoPostal().trim()))
      e['direccion.codigoPostal'] = 'registro.err.codigoPostal';

    if (this.origenFondos().length === 0) e['origenFondos'] = 'registro.err.origen';

    for (const d of DECLARACIONES) {
      if (this.respuestas()[d.clave] === null)
        e['declaraciones.' + d.clave] = 'registro.err.declaracion';
    }

    if (this.interesesSector().length === 0) e['perfil.interesesSector'] = 'registro.err.sector';

    if (!this.aceptaAcuerdo()) {
      e['aceptaAcuerdoCliente'] = 'registro.err.acuerdo';
    }

    if (!this.autorizaTratamientoDatos()) {
      e['autorizaTratamientoDatos'] = 'registro.err.habeas';
    }

    return e;
  });

  private erroresDelPaso(paso: number): string[] {
    return Object.keys(this.errores()).filter((campo) => pasoDe(campo) === paso);
  }

  protected mostrar(campo: string): boolean {
    return (
      (this.intentados().has(pasoDe(campo)) && !!this.errores()[campo]) ||
      !!this.errorServidor()[campo]
    );
  }

  protected mensaje(campo: string): string {
    return this.errores()[campo] ?? this.errorServidor()[campo] ?? '';
  }

  protected alternar<T extends string>(
    lista: { update(f: (v: T[]) => T[]): void },
    codigo: T,
  ): void {
    lista.update((v) => (v.includes(codigo) ? v.filter((c) => c !== codigo) : [...v, codigo]));
  }

  protected responder(clave: Declaracion, valor: boolean): void {
    this.respuestas.update((r) => ({ ...r, [clave]: valor }));
  }

  protected volver(): void {
    this.error.set(null);
    this.paso.update((p) => Math.max(0, p - 1));
  }

  /** Continuar valida solo el paso actual; en el último envía todo. */
  protected avanzar(): void {
    const actual = this.paso();
    this.intentados.update((s) => new Set(s).add(actual));
    this.error.set(null);
    if (this.erroresDelPaso(actual).length > 0) {
      return;
    }
    if (actual < this.ultimo) {
      this.paso.set(actual + 1);
      return;
    }
    this.enviar();
  }

  private planInicial(): PlanRegistro {
    const pedido = this.ruta.snapshot.queryParamMap.get('plan') as IdPlan | null;
    return pedido && PLANES_VALIDOS.includes(pedido) ? pedido : 'basico';
  }

  private datos(): DatosRegistro {
    const r = this.respuestas();
    return {
      nombre: this.nombre().trim(),
      apellido: this.apellido().trim(),
      correo: this.correo().trim().toLowerCase(),
      telefono: this.telefono().trim(),
      contrasena: this.contrasena(),
      identificacion: {
        tipoDocumento: this.tipoDocumento(),
        numeroDocumento: this.numeroDocumento().trim(),
        fechaNacimiento: this.fechaNacimiento(),
        paisCiudadania: this.paisCiudadania(),
        paisNacimiento: this.paisNacimiento(),
        paisResidenciaFiscal: this.paisResidenciaFiscal(),
      },
      direccion: {
        linea: this.linea().trim(),
        ciudad: this.ciudad().trim(),
        departamento: this.departamento().trim(),
        codigoPostal: this.codigoPostal().trim(),
        pais: this.pais(),
      },
      origenFondos: [...this.origenFondos()],
      declaraciones: {
        personaControl: r.personaControl === true,
        afiliadoBolsaFinra: r.afiliadoBolsaFinra === true,
        politicamenteExpuesto: r.politicamenteExpuesto === true,
        familiarExpuesto: r.familiarExpuesto === true,
      },
      perfil: {
        nivelExperiencia: this.nivelExperiencia(),
        interesesMercado: [...this.interesesMercado()],
        interesesSector: [...this.interesesSector()],
      },
      aceptaAcuerdoCliente: true,
      autorizaTratamientoDatos: true,
    };
  }

  private enviar(): void {
    this.enviando.set(true);
    this.errorServidor.set({});
    this.autenticacion.registrar(this.datos()).subscribe({
      next: () => {
        this.enviando.set(false);
        // La contraseña y los datos del bróker no se conservan más allá del registro.
        this.contrasena.set('');
        this.confirmacion.set('');
        this.numeroDocumento.set('');
        // El pago necesita sesión: se ofrece al iniciar sesión (UI-PUB-04 y /app/premium).
        const plan = this.plan();
        guardarPlanPendiente(plan === 'basico' ? null : plan);
        this.router.navigate(['/registro/verificar']);
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        const problema = errorDeAutenticacion(e);
        const campos: Record<string, string> = {};
        for (const [campo, texto] of Object.entries(problema.campos)) {
          campos[campo.replace(/\[\d+\]$/, '')] = texto;
        }
        this.errorServidor.set(campos);
        const primero = Object.keys(campos)[0];
        if (primero) {
          // Lleva al paso donde está el primer campo que ms01 rechazó.
          this.paso.set(pasoDe(primero));
        }
        this.error.set(
          problema.estado === 409
            ? problema.mensaje.includes('documento')
              ? 'registro.err.documentoExiste'
              : 'registro.err.correoExiste'
            : problema.estado === 400
              ? 'registro.err.revisa'
              : problema.mensaje,
        );
        if (problema.estado === 409) {
          this.paso.set(problema.mensaje.includes('documento') ? 1 : 0);
        }
      },
    });
  }
}
