import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
} from '../../core/catalogos-registro';

/** Las mismas reglas que valida ms01 (SolicitudRegistroDto). */
const TELEFONO_E164 = /^\+[1-9]\d{7,14}$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTRASENA = /^(?=.*[A-Za-z])(?=.*\d).{10,72}$/;
const DOCUMENTO = /^[A-Za-z0-9-]{4,20}$/;
const CODIGO_POSTAL = /^[A-Za-z0-9 -]{3,12}$/;
const EDAD_MINIMA = 18;

const PASOS = ['Tu cuenta', 'Identidad y dirección', 'Perfil financiero', 'Acuerdo'] as const;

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
};

function pasoDe(campo: string): number {
  return PASO_DE[campo.split('.')[0].replace(/\[\d+\]$/, '')] ?? 0;
}

/** Cumplió `EDAD_MINIMA` años en `hoy` (fechas AAAA-MM-DD). */
export function esMayorDeEdad(nacimiento: string, hoy = new Date()): boolean {
  const [a, m, d] = nacimiento.split('-').map(Number);
  if (!a || !m || !d) {
    return false;
  }
  const cumple = new Date(Date.UTC(a + EDAD_MINIMA, m - 1, d));
  const limite = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
  return cumple <= limite;
}

/**
 * UI-PUB-02 · Registro por pasos contra POST /api/auth/registro (ms01, 27-oct):
 * datos de la cuenta, los que exige el bróker para abrirla (identificación,
 * dirección, origen de fondos, declaraciones, acuerdo de cliente) y el perfil con
 * intereses. Al crearla se pasa a UI-PUB-03 para verificar el teléfono. Nada se
 * guarda en el almacenamiento del navegador: los datos viven solo en memoria.
 */
@Component({
  selector: 'aud-registro',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="tarjeta formulario formulario--ancho">
      <h1>Crear cuenta</h1>
      <ol class="pasos" aria-label="Pasos del registro">
        @for (p of pasos; track p; let i = $index) {
          <li [class.actual]="i === paso()" [class.hecho]="i < paso()">
            <span class="numero">{{ i + 1 }}</span> {{ p }}
          </li>
        }
      </ol>
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
      }
      <form (ngSubmit)="avanzar()" novalidate>
        @switch (paso()) {
          @case (0) {
            <div class="fila">
              <label>
                <span class="etiqueta">Nombre</span>
                <input
                  name="nombre"
                  [(ngModel)]="nombre"
                  maxlength="80"
                  autocomplete="given-name"
                  [class.invalido]="mostrar('nombre')"
                />
                @if (mostrar('nombre')) {
                  <span class="error-campo">{{ mensaje('nombre') }}</span>
                }
              </label>
              <label>
                <span class="etiqueta">Apellido</span>
                <input
                  name="apellido"
                  [(ngModel)]="apellido"
                  maxlength="80"
                  autocomplete="family-name"
                  [class.invalido]="mostrar('apellido')"
                />
                @if (mostrar('apellido')) {
                  <span class="error-campo">{{ mensaje('apellido') }}</span>
                }
              </label>
            </div>
            <label>
              <span class="etiqueta">Correo</span>
              <input
                name="correo"
                type="email"
                [(ngModel)]="correo"
                maxlength="254"
                autocomplete="email"
                [class.invalido]="mostrar('correo')"
              />
              @if (mostrar('correo')) {
                <span class="error-campo">{{ mensaje('correo') }}</span>
              }
            </label>
            <label>
              <span class="etiqueta">Celular (con indicativo)</span>
              <input
                name="telefono"
                type="tel"
                [(ngModel)]="telefono"
                placeholder="+573001234567"
                autocomplete="tel"
                [class.invalido]="mostrar('telefono')"
              />
              <span class="texto-suave"
                >Aquí te enviaremos el código para verificar la cuenta y para iniciar sesión.</span
              >
              @if (mostrar('telefono')) {
                <span class="error-campo">{{ mensaje('telefono') }}</span>
              }
            </label>
            <label>
              <span class="etiqueta">Contraseña</span>
              <input
                name="contrasena"
                type="password"
                [(ngModel)]="contrasena"
                autocomplete="new-password"
                [class.invalido]="mostrar('contrasena')"
              />
              <span class="texto-suave">Mínimo 10 caracteres, con letras y números.</span>
              @if (mostrar('contrasena')) {
                <span class="error-campo">{{ mensaje('contrasena') }}</span>
              }
            </label>
            <label>
              <span class="etiqueta">Confirmar contraseña</span>
              <input
                name="confirmacion"
                type="password"
                [(ngModel)]="confirmacion"
                autocomplete="new-password"
                [class.invalido]="mostrar('confirmacion')"
              />
              @if (mostrar('confirmacion')) {
                <span class="error-campo">{{ mensaje('confirmacion') }}</span>
              }
            </label>
          }
          @case (1) {
            <p class="texto-suave">
              El bróker los exige por ley para abrir tu cuenta. No se muestran a otros usuarios.
            </p>
            <div class="fila">
              <label>
                <span class="etiqueta">Tipo de documento</span>
                <select name="tipoDocumento" [(ngModel)]="tipoDocumento">
                  @for (t of tiposDocumento; track t.codigo) {
                    <option [value]="t.codigo">{{ t.nombre }}</option>
                  }
                </select>
              </label>
              <label>
                <span class="etiqueta">Número de documento</span>
                <input
                  name="numeroDocumento"
                  [(ngModel)]="numeroDocumento"
                  maxlength="20"
                  autocomplete="off"
                  [class.invalido]="mostrar('identificacion.numeroDocumento')"
                />
                @if (mostrar('identificacion.numeroDocumento')) {
                  <span class="error-campo">{{ mensaje('identificacion.numeroDocumento') }}</span>
                }
              </label>
            </div>
            <label>
              <span class="etiqueta">Fecha de nacimiento</span>
              <input
                name="fechaNacimiento"
                type="date"
                [(ngModel)]="fechaNacimiento"
                autocomplete="bday"
                [class.invalido]="mostrar('identificacion.fechaNacimiento')"
              />
              @if (mostrar('identificacion.fechaNacimiento')) {
                <span class="error-campo">{{ mensaje('identificacion.fechaNacimiento') }}</span>
              }
            </label>
            <div class="fila fila--tres">
              <label>
                <span class="etiqueta">País de ciudadanía</span>
                <select name="paisCiudadania" [(ngModel)]="paisCiudadania">
                  @for (p of paises; track p.codigo) {
                    <option [value]="p.codigo">{{ p.nombre }}</option>
                  }
                </select>
              </label>
              <label>
                <span class="etiqueta">País de nacimiento</span>
                <select name="paisNacimiento" [(ngModel)]="paisNacimiento">
                  @for (p of paises; track p.codigo) {
                    <option [value]="p.codigo">{{ p.nombre }}</option>
                  }
                </select>
              </label>
              <label>
                <span class="etiqueta">Residencia fiscal</span>
                <select name="paisResidenciaFiscal" [(ngModel)]="paisResidenciaFiscal">
                  @for (p of paises; track p.codigo) {
                    <option [value]="p.codigo">{{ p.nombre }}</option>
                  }
                </select>
              </label>
            </div>
            <label>
              <span class="etiqueta">Dirección</span>
              <input
                name="linea"
                [(ngModel)]="linea"
                maxlength="120"
                autocomplete="street-address"
                placeholder="Calle 40 # 8-50, apto 301"
                [class.invalido]="mostrar('direccion.linea')"
              />
              @if (mostrar('direccion.linea')) {
                <span class="error-campo">{{ mensaje('direccion.linea') }}</span>
              }
            </label>
            <div class="fila">
              <label>
                <span class="etiqueta">Ciudad</span>
                <input
                  name="ciudad"
                  [(ngModel)]="ciudad"
                  maxlength="80"
                  autocomplete="address-level2"
                  [class.invalido]="mostrar('direccion.ciudad')"
                />
                @if (mostrar('direccion.ciudad')) {
                  <span class="error-campo">{{ mensaje('direccion.ciudad') }}</span>
                }
              </label>
              <label>
                <span class="etiqueta">Departamento o estado</span>
                <input
                  name="departamento"
                  [(ngModel)]="departamento"
                  maxlength="80"
                  autocomplete="address-level1"
                  [class.invalido]="mostrar('direccion.departamento')"
                />
                @if (mostrar('direccion.departamento')) {
                  <span class="error-campo">{{ mensaje('direccion.departamento') }}</span>
                }
              </label>
            </div>
            <div class="fila">
              <label>
                <span class="etiqueta">Código postal</span>
                <input
                  name="codigoPostal"
                  [(ngModel)]="codigoPostal"
                  maxlength="12"
                  autocomplete="postal-code"
                  [class.invalido]="mostrar('direccion.codigoPostal')"
                />
                @if (mostrar('direccion.codigoPostal')) {
                  <span class="error-campo">{{ mensaje('direccion.codigoPostal') }}</span>
                }
              </label>
              <label>
                <span class="etiqueta">País de residencia</span>
                <select name="pais" [(ngModel)]="pais">
                  @for (p of paises; track p.codigo) {
                    <option [value]="p.codigo">{{ p.nombre }}</option>
                  }
                </select>
              </label>
            </div>
          }
          @case (2) {
            <fieldset>
              <legend class="etiqueta">¿De dónde viene el dinero que vas a invertir?</legend>
              @for (o of origenes; track o.codigo) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [name]="'origen-' + o.codigo"
                    [checked]="origenFondos().includes(o.codigo)"
                    (change)="alternar(origenFondos, o.codigo)"
                  />
                  {{ o.nombre }}
                </label>
              }
              @if (mostrar('origenFondos')) {
                <span class="error-campo">{{ mensaje('origenFondos') }}</span>
              }
            </fieldset>
            <fieldset>
              <legend class="etiqueta">Declaraciones que pide el bróker</legend>
              @for (d of declaraciones; track d.clave) {
                <div class="declaracion">
                  <span>{{ d.pregunta }}</span>
                  <span class="texto-suave">{{ d.ayuda }}</span>
                  <div class="opciones">
                    <label class="casilla">
                      <input
                        type="radio"
                        [name]="'declaracion-' + d.clave"
                        [checked]="respuestas()[d.clave] === true"
                        (change)="responder(d.clave, true)"
                      />
                      Sí
                    </label>
                    <label class="casilla">
                      <input
                        type="radio"
                        [name]="'declaracion-' + d.clave"
                        [checked]="respuestas()[d.clave] === false"
                        (change)="responder(d.clave, false)"
                      />
                      No
                    </label>
                  </div>
                  @if (mostrar('declaraciones.' + d.clave)) {
                    <span class="error-campo">{{ mensaje('declaraciones.' + d.clave) }}</span>
                  }
                </div>
              }
            </fieldset>
            <label>
              <span class="etiqueta">Experiencia en bolsa</span>
              <select name="nivelExperiencia" [(ngModel)]="nivelExperiencia">
                @for (n of niveles; track n.codigo) {
                  <option [value]="n.codigo">{{ n.nombre }}</option>
                }
              </select>
            </label>
            <fieldset>
              <legend class="etiqueta">Sectores que te interesan</legend>
              <span class="texto-suave">Con ellos armamos tu tablero de inicio.</span>
              <div class="opciones opciones--rejilla">
                @for (s of sectores; track s.codigo) {
                  <label class="casilla">
                    <input
                      type="checkbox"
                      [name]="'sector-' + s.codigo"
                      [checked]="interesesSector().includes(s.codigo)"
                      (change)="alternar(interesesSector, s.codigo)"
                    />
                    {{ s.nombre }}
                  </label>
                }
              </div>
              @if (mostrar('perfil.interesesSector')) {
                <span class="error-campo">{{ mensaje('perfil.interesesSector') }}</span>
              }
            </fieldset>
            <fieldset>
              <legend class="etiqueta">Mercados (opcional)</legend>
              <div class="opciones">
                @for (m of mercados; track m.codigo) {
                  <label class="casilla">
                    <input
                      type="checkbox"
                      [name]="'mercado-' + m.codigo"
                      [checked]="interesesMercado().includes(m.codigo)"
                      (change)="alternar(interesesMercado, m.codigo)"
                    />
                    {{ m.nombre }}
                  </label>
                }
              </div>
            </fieldset>
          }
          @case (3) {
            <p>
              Tu cuenta de inversión la abre nuestro bróker, Alpaca Securities. Para crearla debes
              aceptar su
              <a [href]="urlAcuerdo" target="_blank" rel="noopener">acuerdo de cliente</a>. La fecha
              y la dirección IP de tu aceptación quedan registradas.
            </p>
            <label class="casilla">
              <input name="aceptaAcuerdoCliente" type="checkbox" [(ngModel)]="aceptaAcuerdo" />
              Leí y acepto el acuerdo de cliente del bróker y el tratamiento de mis datos
              personales.
            </label>
            @if (mostrar('aceptaAcuerdoCliente')) {
              <span class="error-campo">{{ mensaje('aceptaAcuerdoCliente') }}</span>
            }
          }
        }
        <div class="acciones">
          @if (paso() > 0) {
            <button class="boton" type="button" (click)="volver()" [disabled]="enviando()">
              Atrás
            </button>
          }
          <button class="boton boton--primario" type="submit" [disabled]="enviando()">
            @if (paso() < ultimo) {
              Continuar
            } @else {
              {{ enviando() ? 'Creando cuenta…' : 'Crear cuenta' }}
            }
          </button>
        </div>
      </form>
      <p class="texto-suave">¿Ya tienes cuenta? <a routerLink="/login">Inicia sesión</a></p>
    </section>
  `,
  styles: `
    .formulario--ancho {
      max-width: 560px;
    }
    .pasos {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
    .pasos .numero {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      border: 1px solid var(--borde);
      border-radius: 50%;
      font-size: 0.75rem;
    }
    .pasos .actual {
      font-weight: 600;
      color: inherit;
    }
    .pasos .actual .numero,
    .pasos .hecho .numero {
      border-color: var(--positivo);
    }
    fieldset {
      display: grid;
      gap: 6px;
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }
    .declaracion {
      display: grid;
      gap: 2px;
      padding: 8px 0;
      border-top: 1px solid var(--borde);
    }
    .opciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
    }
    .opciones--rejilla {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    }
    .fila--tres {
      grid-template-columns: repeat(3, 1fr);
    }
    .acciones {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .acciones .boton--primario {
      margin-left: auto;
    }
    @media (max-width: 480px) {
      .fila--tres {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class Registro {
  private readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);

  protected readonly pasos = PASOS;
  protected readonly ultimo = PASOS.length - 1;
  protected readonly tiposDocumento = TIPOS_DOCUMENTO;
  protected readonly paises = PAISES;
  protected readonly origenes = ORIGENES_FONDOS;
  protected readonly declaraciones = DECLARACIONES;
  protected readonly niveles = NIVELES_EXPERIENCIA;
  protected readonly sectores = SECTORES;
  protected readonly mercados = MERCADOS;
  protected readonly urlAcuerdo = URL_ACUERDO_CLIENTE;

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
  // Paso 4 · acuerdo
  protected readonly aceptaAcuerdo = signal(false);

  protected readonly enviando = signal(false);
  /** Pasos en los que ya se intentó continuar: solo ahí se muestran los errores locales. */
  private readonly intentados = signal<ReadonlySet<number>>(new Set());
  protected readonly error = signal<string | null>(null);
  /** Errores por campo que devolvió ms01 (400), con la ruta como llave. */
  private readonly errorServidor = signal<Record<string, string>>({});

  /** Validación local, con los mismos criterios que ms01. */
  private readonly errores = computed<Record<string, string>>(() => {
    const e: Record<string, string> = {};
    if (!this.nombre().trim()) e['nombre'] = 'Escribe tu nombre.';
    if (!this.apellido().trim()) e['apellido'] = 'Escribe tu apellido.';
    if (!CORREO.test(this.correo().trim())) e['correo'] = 'Escribe un correo válido.';
    if (!TELEFONO_E164.test(this.telefono().trim()))
      e['telefono'] = 'Usa el formato internacional, por ejemplo +573001234567.';
    if (!CONTRASENA.test(this.contrasena()))
      e['contrasena'] = 'Debe tener entre 10 y 72 caracteres, con letras y números.';
    if (this.confirmacion() !== this.contrasena())
      e['confirmacion'] = 'Las contraseñas no coinciden.';

    if (!DOCUMENTO.test(this.numeroDocumento().trim()))
      e['identificacion.numeroDocumento'] = 'De 4 a 20 letras o números, sin espacios ni puntos.';
    if (!this.fechaNacimiento())
      e['identificacion.fechaNacimiento'] = 'Escribe tu fecha de nacimiento.';
    else if (!esMayorDeEdad(this.fechaNacimiento()))
      e['identificacion.fechaNacimiento'] = `Debes tener al menos ${EDAD_MINIMA} años.`;
    if (!this.linea().trim()) e['direccion.linea'] = 'Escribe tu dirección.';
    if (!this.ciudad().trim()) e['direccion.ciudad'] = 'Escribe tu ciudad.';
    if (!this.departamento().trim())
      e['direccion.departamento'] = 'Escribe tu departamento o estado.';
    if (!CODIGO_POSTAL.test(this.codigoPostal().trim()))
      e['direccion.codigoPostal'] = 'Escribe tu código postal (3 a 12 caracteres).';

    if (this.origenFondos().length === 0)
      e['origenFondos'] = 'Elige al menos un origen de los fondos.';
    for (const d of DECLARACIONES) {
      if (this.respuestas()[d.clave] === null) e['declaraciones.' + d.clave] = 'Responde sí o no.';
    }
    if (this.interesesSector().length === 0)
      e['perfil.interesesSector'] = 'Elige al menos un sector.';

    if (!this.aceptaAcuerdo())
      e['aceptaAcuerdoCliente'] = 'Debes aceptar el acuerdo de cliente para abrir la cuenta.';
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
              ? 'Ya existe una cuenta con ese documento de identidad.'
              : 'Ya existe una cuenta con ese correo. ¿Quieres iniciar sesión?'
            : problema.estado === 400
              ? 'Revisa los datos marcados.'
              : problema.mensaje,
        );
        if (problema.estado === 409) {
          this.paso.set(problema.mensaje.includes('documento') ? 1 : 0);
        }
      },
    });
  }
}
