import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import { SincronizacionIdentificacionPanel } from '../../compartido/sincronizacion-identificacion';
import { CODIGO_POSTAL, DOCUMENTO, esMayorDeEdad } from '../../core/validacion';
import { errorDeAutenticacion } from '../../core/autenticacion';
import { PAISES, TIPOS_DOCUMENTO } from '../../core/catalogos-registro';
import {
  Cuenta,
  CambiosIdentificacion,
  DatosBrokerEditables,
  MisDatosBroker,
  NOMBRES_CAMPO_BROKER,
  TEXTO_FASE,
  UsuarioMe,
  faseCustodio,
} from '../../core/cuenta';

/** Solo letras (con tildes), números y espacios: lo que acepta el custodio en nombres y dirección. */
const SIMBOLOS = /[^\p{L}\p{N} #-]/u;

/**
 * S6-36 · HU-08 CA3 (backlog) / HU-05 CA3 (especificación), CU-34 y RF-57.
 * PUT conserva la corrección de apertura cuando ms01 la permite (corregible).
 * En otro caso PATCH envía solo identificación modificada y sigue el resultado asíncrono.
 */
@Component({
  selector: 'aud-datos-broker',
  imports: [
    FormsModule,
    OpcionesPipe,
    PestanasPerfil,
    Revelar,
    RouterLink,
    Selector,
    TranslocoPipe,
    SincronizacionIdentificacionPanel,
  ],
  template: `
    <span class="etiqueta">UI-INV-22b</span>
    <h1>{{ 'datosBroker.titulo' | transloco }}</h1>
    <aud-pestanas-perfil />
    <aud-sincronizacion-identificacion
      [inicioAutomatico]="false"
      (actualizado)="recibirUsuario($event)"
    />

    @if (errorCarga()) {
      <div class="aviso aviso--error" role="alert">{{ errorCarga()! | transloco }}</div>
    } @else if (datos(); as d) {
      <section class="tarjeta" audRevelar>
        <h2>{{ fase().titulo | transloco }}</h2>
        <p class="texto-suave">{{ fase().detalle | transloco }}</p>
        @if (d.rechazo; as r) {
          @if (r.interno) {
            <div class="aviso aviso--info" role="status">
              {{ 'datosBroker.interno' | transloco }}
            </div>
          } @else {
            <div class="aviso aviso--error" role="alert">
              <p>{{ 'datosBroker.corrija' | transloco }}</p>
              @if (r.campos.length > 0) {
                <ul class="objetados">
                  @for (c of r.campos; track c) {
                    <li>{{ nombreCampo(c) | transloco }}</li>
                  }
                </ul>
              }
              @if (r.motivo) {
                <p class="motivo">{{ 'datosBroker.motivo' | transloco }} {{ r.motivo }}</p>
              }
            </div>
          }
        }
        @if (guardado()) {
          <div class="aviso aviso--exito" role="status">
            {{ 'datosBroker.enviado' | transloco }}
          </div>
        }
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'datosBroker.datos' | transloco }}</h2>
        @if (errorGuardar()) {
          <div class="aviso aviso--error" role="alert">{{ errorGuardar()! | transloco }}</div>
        }
        <form class="campos" (ngSubmit)="guardar()" novalidate>
          <fieldset [disabled]="bloqueado()">
            <div class="fila">
              <label [class.objetado]="objetado('nombre')">
                <span class="etiqueta">{{ 'registro.nombre' | transloco }}</span>
                <input name="nombre" [(ngModel)]="f.nombre" maxlength="80" required />
                @if (error('nombre')) {
                  <span class="error-campo">{{ error('nombre')! | transloco }}</span>
                }
              </label>
              <label [class.objetado]="objetado('apellido')">
                <span class="etiqueta">{{ 'registro.apellido' | transloco }}</span>
                <input name="apellido" [(ngModel)]="f.apellido" maxlength="80" required />
                @if (error('apellido')) {
                  <span class="error-campo">{{ error('apellido')! | transloco }}</span>
                }
              </label>
            </div>
            <div class="fila">
              <label>
                <span class="etiqueta">{{ 'registro.tipoDocumento' | transloco }}</span>
                <aud-selector
                  name="tipoDocumento"
                  [deshabilitado]="bloqueado()"
                  [opciones]="tiposDocumento | opciones"
                  [valor]="f.identificacion.tipoDocumento"
                  (valorChange)="
                    f.identificacion.tipoDocumento = $event ?? f.identificacion.tipoDocumento
                  "
                />
                @if (error('identificacion.tipoDocumento')) {
                  <span class="error-campo">{{
                    error('identificacion.tipoDocumento')! | transloco
                  }}</span>
                }
              </label>
              <label [class.objetado]="objetado('numeroDocumento')">
                <span class="etiqueta">{{ 'registro.numeroDocumento' | transloco }}</span>
                <input
                  name="numeroDocumento"
                  [(ngModel)]="f.identificacion.numeroDocumento"
                  maxlength="20"
                  autocomplete="off"
                  [placeholder]="documentoActual()"
                />
                <span class="texto-suave ayuda">{{
                  'datosBroker.documentoAyuda' | transloco
                }}</span>
                @if (error('identificacion.numeroDocumento')) {
                  <span class="error-campo">{{
                    error('identificacion.numeroDocumento')! | transloco
                  }}</span>
                }
              </label>
            </div>
            <label [class.objetado]="objetado('fechaNacimiento')">
              <span class="etiqueta">{{ 'registro.fechaNacimiento' | transloco }}</span>
              <input
                name="fechaNacimiento"
                type="date"
                [(ngModel)]="f.identificacion.fechaNacimiento"
              />
              @if (error('identificacion.fechaNacimiento')) {
                <span class="error-campo">{{
                  error('identificacion.fechaNacimiento')! | transloco
                }}</span>
              }
            </label>
            <div class="fila fila--tres">
              <label [class.objetado]="objetado('paisCiudadania')">
                <span class="etiqueta">{{ 'registro.paisCiudadania' | transloco }}</span>
                <aud-selector
                  name="paisCiudadania"
                  [deshabilitado]="bloqueado()"
                  [opciones]="paises | opciones"
                  [valor]="f.identificacion.paisCiudadania"
                  (valorChange)="
                    f.identificacion.paisCiudadania = $event ?? f.identificacion.paisCiudadania
                  "
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
                @if (error('identificacion.paisCiudadania')) {
                  <span class="error-campo">{{
                    error('identificacion.paisCiudadania')! | transloco
                  }}</span>
                }
              </label>
              <label [class.objetado]="objetado('paisNacimiento')">
                <span class="etiqueta">{{ 'registro.paisNacimiento' | transloco }}</span>
                <aud-selector
                  name="paisNacimiento"
                  [deshabilitado]="bloqueado()"
                  [opciones]="paises | opciones"
                  [valor]="f.identificacion.paisNacimiento"
                  (valorChange)="
                    f.identificacion.paisNacimiento = $event ?? f.identificacion.paisNacimiento
                  "
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
                @if (error('identificacion.paisNacimiento')) {
                  <span class="error-campo">{{
                    error('identificacion.paisNacimiento')! | transloco
                  }}</span>
                }
              </label>
              <label [class.objetado]="objetado('paisResidenciaFiscal')">
                <span class="etiqueta">{{ 'registro.residenciaFiscal' | transloco }}</span>
                <aud-selector
                  name="paisResidenciaFiscal"
                  [deshabilitado]="bloqueado()"
                  [opciones]="paises | opciones"
                  [valor]="f.identificacion.paisResidenciaFiscal"
                  (valorChange)="
                    f.identificacion.paisResidenciaFiscal =
                      $event ?? f.identificacion.paisResidenciaFiscal
                  "
                  [buscable]="true"
                  [etiquetaBuscar]="'formulario.buscar' | transloco"
                />
                @if (error('identificacion.paisResidenciaFiscal')) {
                  <span class="error-campo">{{
                    error('identificacion.paisResidenciaFiscal')! | transloco
                  }}</span>
                }
              </label>
            </div>
            <label [class.objetado]="objetado('direccion.linea')">
              <span class="etiqueta">{{ 'registro.direccion' | transloco }}</span>
              <input name="linea" [(ngModel)]="f.direccion.linea" maxlength="120" />
              @if (error('direccion.linea')) {
                <span class="error-campo">{{ error('direccion.linea')! | transloco }}</span>
              }
            </label>
            <div class="fila fila--tres">
              <label [class.objetado]="objetado('direccion.ciudad')">
                <span class="etiqueta">{{ 'registro.ciudad' | transloco }}</span>
                <input name="ciudad" [(ngModel)]="f.direccion.ciudad" maxlength="80" />
                @if (error('direccion.ciudad')) {
                  <span class="error-campo">{{ error('direccion.ciudad')! | transloco }}</span>
                }
              </label>
              <label [class.objetado]="objetado('direccion.departamento')">
                <span class="etiqueta">{{ 'registro.departamento' | transloco }}</span>
                <input name="departamento" [(ngModel)]="f.direccion.departamento" maxlength="80" />
                @if (error('direccion.departamento')) {
                  <span class="error-campo">{{
                    error('direccion.departamento')! | transloco
                  }}</span>
                }
              </label>
              <label [class.objetado]="objetado('direccion.codigoPostal')">
                <span class="etiqueta">{{ 'registro.codigoPostal' | transloco }}</span>
                <input name="codigoPostal" [(ngModel)]="f.direccion.codigoPostal" maxlength="12" />
                @if (error('direccion.codigoPostal')) {
                  <span class="error-campo">{{
                    error('direccion.codigoPostal')! | transloco
                  }}</span>
                }
              </label>
            </div>
            <label [class.objetado]="objetado('direccion.pais')">
              <span class="etiqueta">{{ 'registro.paisResidencia' | transloco }}</span>
              <aud-selector
                name="pais"
                [deshabilitado]="bloqueado()"
                [opciones]="paises | opciones"
                [valor]="f.direccion.pais"
                (valorChange)="f.direccion.pais = $event ?? f.direccion.pais"
                [buscable]="true"
                [etiquetaBuscar]="'formulario.buscar' | transloco"
              />
              @if (error('direccion.pais')) {
                <span class="error-campo">{{ error('direccion.pais')! | transloco }}</span>
              }
            </label>
          </fieldset>
          <button class="boton boton--primario" type="submit" [disabled]="bloqueado()">
            {{
              (guardando()
                ? 'perfil.guardando'
                : porApertura()
                  ? 'datosBroker.guardar'
                  : 'datosBroker.guardarCambios'
              ) | transloco
            }}
          </button>
        </form>
        <a class="boton boton--texto" routerLink="/app/perfil">{{
          'datosBroker.volver' | transloco
        }}</a>
      </section>
    } @else {
      <p class="texto-suave" role="status">{{ 'perfil.cargando' | transloco }}</p>
    }
  `,
  styles: `
    section {
      margin-top: 20px;
    }
    h2 {
      margin-bottom: 12px;
    }
    form,
    fieldset {
      display: grid;
      gap: 14px;
    }
    fieldset {
      border: 0;
      padding: 0;
      margin: 0;
      min-width: 0;
    }
    .fila {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .fila--tres {
      grid-template-columns: repeat(3, 1fr);
    }
    label {
      display: grid;
      gap: 4px;
    }
    .objetado input,
    .objetado select {
      border-color: var(--negativo);
      box-shadow: 0 0 0 2px var(--negativo-fondo);
    }
    .objetado .etiqueta::after {
      content: ' ⚠';
    }
    .objetados {
      margin: 6px 0;
      padding-left: 20px;
    }
    .motivo {
      font-size: 0.85em;
      opacity: 0.8;
      overflow-wrap: anywhere;
    }
    .ayuda {
      font-size: 0.85em;
    }
    @media (max-width: 760px) {
      .fila,
      .fila--tres {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DatosBroker implements OnInit {
  private readonly cuenta = inject(Cuenta);
  private readonly destruccion = inject(DestroyRef);
  private readonly seguimiento = viewChild(SincronizacionIdentificacionPanel);
  private readonly usuario = signal<UsuarioMe | null>(null);
  private anteriores: DatosBrokerEditables = DatosBroker.vacio();

  protected readonly tiposDocumento = TIPOS_DOCUMENTO;
  protected readonly paises = PAISES;

  protected readonly datos = signal<MisDatosBroker | null>(null);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly errorGuardar = signal<string | null>(null);
  protected readonly errores = signal<Record<string, string>>({});
  protected readonly guardando = signal(false);
  protected readonly guardado = signal(false);
  protected readonly documentoActual = signal('');
  protected readonly bloqueado = computed(
    () =>
      !this.usuario() ||
      this.guardando() ||
      this.usuario()?.sincronizacionBroker?.estado === 'PENDIENTE',
  );
  protected readonly porApertura = computed(
    () => !!this.datos()?.corregible && faseCustodio(this.datos()?.cuentaBrokerEstado) !== 'lista',
  );

  /** Copia editable de los datos (el número de documento empieza vacío = no cambia). */
  protected f: DatosBrokerEditables = DatosBroker.vacio();

  protected readonly fase = computed(
    () => TEXTO_FASE[faseCustodio(this.datos()?.cuentaBrokerEstado)],
  );

  ngOnInit(): void {
    forkJoin({ datos: this.cuenta.datosBroker(), usuario: this.cuenta.yo() })
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: ({ datos, usuario }) => {
          this.aplicar(datos);
          this.recibirUsuario(usuario);
          this.seguimiento()?.aplicar(usuario);
        },
        error: (e: unknown) => this.errorCarga.set(errorDeAutenticacion(e).mensaje),
      });
  }

  protected recibirUsuario(usuario: UsuarioMe): void {
    this.usuario.set(usuario);
    this.datos.update((datos) =>
      datos && usuario.perfil?.cuentaBrokerEstado
        ? { ...datos, cuentaBrokerEstado: usuario.perfil.cuentaBrokerEstado }
        : datos,
    );
  }

  protected objetado(campo: string): boolean {
    return this.datos()?.rechazo?.campos.includes(campo) ?? false;
  }

  protected nombreCampo(campo: string): string {
    return NOMBRES_CAMPO_BROKER[campo] ?? campo;
  }

  protected error(campo: string): string | null {
    return this.errores()[campo] ?? null;
  }

  protected guardar(): void {
    if (this.bloqueado()) return;
    const locales = validar(this.f);
    this.errores.set(locales);
    this.errorGuardar.set(null);
    this.guardado.set(false);
    if (Object.keys(locales).length > 0) {
      return;
    }
    if (!this.porApertura()) {
      const cambios = this.cambios();
      if (Object.keys(cambios).length === 0) {
        this.errorGuardar.set('datosBroker.sinCambios');
        return;
      }
      this.guardando.set(true);
      this.cuenta
        .actualizarIdentificacion(cambios)
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (usuario) => {
            this.guardando.set(false);
            this.anteriores = structuredClone(this.f);
            // El documento solo se muestra enmascarado; una entrada vacía conserva el valor.
            const documento = this.f.identificacion.numeroDocumento;
            if (documento) {
              this.documentoActual.set(
                '*'.repeat(Math.max(0, documento.length - 3)) + documento.slice(-3),
              );
            }
            this.f.identificacion.numeroDocumento = '';
            this.anteriores.identificacion.numeroDocumento = '';
            this.recibirUsuario(usuario);
            this.seguimiento()?.aplicar(usuario);
          },
          error: (e: unknown) => this.falloGuardar(e),
        });
      return;
    }
    this.guardando.set(true);
    this.cuenta
      .corregirDatosBroker(this.f)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (d) => {
          this.guardando.set(false);
          this.guardado.set(true);
          this.aplicar(d);
        },
        error: (e: unknown) => this.falloGuardar(e),
      });
  }

  private falloGuardar(error: unknown): void {
    this.guardando.set(false);
    const problema = errorDeAutenticacion(error);
    this.errores.set(problema.campos);
    this.errorGuardar.set(problema.mensaje);
  }

  private cambios(): CambiosIdentificacion {
    const cambios: CambiosIdentificacion = {};
    for (const campo of ['nombre', 'apellido'] as const) {
      if (this.f[campo].trim() !== this.anteriores[campo].trim()) {
        cambios[campo] = this.f[campo].trim();
      }
    }
    const identificacion: Partial<DatosBrokerEditables['identificacion']> = {};
    for (const campo of Object.keys(
      this.f.identificacion,
    ) as (keyof DatosBrokerEditables['identificacion'])[]) {
      const valor = this.f.identificacion[campo].trim();
      if (campo === 'numeroDocumento' && !valor) continue;
      if (valor !== this.anteriores.identificacion[campo].trim()) identificacion[campo] = valor;
    }
    const direccion: Partial<DatosBrokerEditables['direccion']> = {};
    for (const campo of Object.keys(
      this.f.direccion,
    ) as (keyof DatosBrokerEditables['direccion'])[]) {
      const valor = this.f.direccion[campo].trim();
      if (valor !== this.anteriores.direccion[campo].trim()) direccion[campo] = valor;
    }
    if (Object.keys(identificacion).length > 0) cambios.identificacion = identificacion;
    if (Object.keys(direccion).length > 0) cambios.direccion = direccion;
    return cambios;
  }

  private aplicar(d: MisDatosBroker): void {
    this.datos.set(d);
    this.documentoActual.set(d.identificacion.numeroDocumento);
    this.f = {
      nombre: d.nombre,
      apellido: d.apellido,
      identificacion: { ...d.identificacion, numeroDocumento: '' },
      direccion: { ...d.direccion },
    };
    this.anteriores = structuredClone(this.f);
  }

  private static vacio(): DatosBrokerEditables {
    return {
      nombre: '',
      apellido: '',
      identificacion: {
        tipoDocumento: 'CC',
        numeroDocumento: '',
        fechaNacimiento: '',
        paisCiudadania: 'COL',
        paisNacimiento: 'COL',
        paisResidenciaFiscal: 'COL',
      },
      direccion: { linea: '', ciudad: '', departamento: '', codigoPostal: '', pais: 'COL' },
    };
  }
}

/**
 * Validación local con las mismas reglas de ms01, más la del custodio: nombres,
 * ciudad y departamento sin puntos ni símbolos (Alpaca rechazó "Bogotá D.C.").
 */
export function validar(f: DatosBrokerEditables): Record<string, string> {
  const errores: Record<string, string> = {};
  const requerido = 'datosBroker.err.requerido';
  const simbolos = 'datosBroker.err.simbolos';
  for (const [campo, valor] of [
    ['nombre', f.nombre],
    ['apellido', f.apellido],
    ['direccion.ciudad', f.direccion.ciudad],
    ['direccion.departamento', f.direccion.departamento],
  ] as const) {
    if (!valor.trim()) {
      errores[campo] = requerido;
    } else if (SIMBOLOS.test(valor)) {
      errores[campo] = simbolos;
    }
  }
  if (!f.direccion.linea.trim()) {
    errores['direccion.linea'] = requerido;
  }
  if (!CODIGO_POSTAL.test(f.direccion.codigoPostal.trim())) {
    errores['direccion.codigoPostal'] = 'registro.err.codigoPostal';
  }
  const documento = f.identificacion.numeroDocumento;
  if (documento && !DOCUMENTO.test(documento.trim())) {
    errores['identificacion.numeroDocumento'] = 'datosBroker.err.documento';
  }
  if (!f.identificacion.fechaNacimiento) {
    errores['identificacion.fechaNacimiento'] = requerido;
  } else if (!esMayorDeEdad(f.identificacion.fechaNacimiento)) {
    errores['identificacion.fechaNacimiento'] = 'registro.err.edad';
  }
  return errores;
}
