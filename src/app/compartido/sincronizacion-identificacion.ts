import {
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';
import { errorDeAutenticacion } from '../core/autenticacion';
import { Cuenta, SincronizacionIdentificacion, UsuarioMe } from '../core/cuenta';

const INTERVALO_CONSULTA_MS = 5_000;
const CONSULTAS_MAXIMAS = 24;

/** S6-36 · HU-08 CA3 / HU-05 CA3: solo consulta estado; no conserva valores del formulario. */
@Component({
  selector: 'aud-sincronizacion-identificacion',
  imports: [TranslocoPipe],
  template: `
    @if (estado(); as s) {
      <div
        class="aviso"
        [class.aviso--info]="s.estado === 'PENDIENTE'"
        [class.aviso--exito]="s.estado === 'SINCRONIZADO'"
        [class.aviso--error]="s.estado === 'RECHAZADO'"
        role="status"
        aria-live="polite"
      >
        <p>{{ 'sincronizacion.' + s.estado | transloco }}</p>
        @if (s.estado === 'RECHAZADO' && s.motivo) {
          <p class="motivo">{{ s.motivo }}</p>
        }
        @if (s.estado === 'PENDIENTE' && consultas >= maximo) {
          <p>{{ 'sincronizacion.tope' | transloco }}</p>
        }
      </div>
    }
    @if (error()) {
      <div class="aviso aviso--error" role="alert">{{ error() }}</div>
    }
    @if (estado() || error()) {
      <button
        class="boton boton--texto"
        type="button"
        [disabled]="consultando()"
        (click)="consultar()"
      >
        {{ 'sincronizacion.actualizar' | transloco }}
      </button>
    }
  `,
  styles: `
    .motivo {
      overflow-wrap: anywhere;
    }
  `,
})
export class SincronizacionIdentificacionPanel implements OnInit, OnDestroy {
  private readonly cuenta = inject(Cuenta);
  private readonly destruccion = inject(DestroyRef);
  readonly actualizado = output<UsuarioMe>();
  readonly inicioAutomatico = input(true);
  readonly gestionExterna = input(false);
  readonly usuario = input<UsuarioMe | null>(null);
  readonly consultaSolicitada = output<void>();
  protected readonly estado = signal<SincronizacionIdentificacion | undefined>(undefined);
  protected readonly error = signal<string | null>(null);
  protected readonly consultando = signal(false);
  protected readonly maximo = CONSULTAS_MAXIMAS;
  protected consultas = 0;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private peticion: Subscription | undefined;

  constructor() {
    effect(() => {
      const usuario = this.usuario();
      if (usuario) this.estado.set(usuario.sincronizacionBroker);
    });
  }

  ngOnInit(): void {
    if (this.inicioAutomatico() && !this.gestionExterna()) this.consultar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  /** La respuesta del PATCH ya contiene el estado nuevo; reinicia su seguimiento. */
  aplicar(usuario: UsuarioMe): void {
    clearTimeout(this.temporizador);
    this.peticion?.unsubscribe();
    this.consultando.set(false);
    this.consultas = 0;
    this.error.set(null);
    this.recibir(usuario);
  }

  protected consultar(): void {
    if (this.gestionExterna()) {
      this.consultaSolicitada.emit();
      return;
    }
    if (this.consultando()) return;
    clearTimeout(this.temporizador);
    this.consultas = 0;
    this.una();
  }

  private una(): void {
    this.consultando.set(true);
    this.error.set(null);
    this.peticion = this.cuenta
      .yo()
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (usuario) => {
          this.consultando.set(false);
          this.consultas += 1;
          this.recibir(usuario);
        },
        error: (error: unknown) => {
          this.consultando.set(false);
          this.error.set(errorDeAutenticacion(error).mensaje);
        },
      });
  }

  private recibir(usuario: UsuarioMe): void {
    this.estado.set(usuario.sincronizacionBroker);
    this.actualizado.emit(usuario);
    if (
      usuario.sincronizacionBroker?.estado === 'PENDIENTE' &&
      this.consultas < CONSULTAS_MAXIMAS
    ) {
      this.temporizador = setTimeout(() => this.una(), INTERVALO_CONSULTA_MS);
    }
  }
}
