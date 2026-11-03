import { Component, computed, inject, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Autenticacion } from '../core/autenticacion';
import { Mercados } from '../core/mercados';
import { Reloj, horaEn } from '../core/reloj';
import { RUTA_INICIAL, Sesion } from '../core/sesion';

/**
 * CMP-01: barra superior de las divisiones con sesión: estado de los mercados con
 * el reloj en ET y Bogotá, avisos, usuario y cerrar sesión. En celular muestra el
 * botón del menú (☰) que abre el menú lateral.
 */
@Component({
  selector: 'aud-barra-superior',
  imports: [RouterLink],
  template: `
    <button
      class="boton boton--texto menu"
      type="button"
      (click)="abrirMenu.emit()"
      aria-label="Abrir menú"
    >
      ☰
    </button>
    <div class="mercados">
      @for (m of mercados.lista(); track m.codigo) {
        <span class="pastilla" [class.pastilla--positivo]="m.estado === 'abierto'">
          <span aria-hidden="true">●</span> {{ m.codigo }} ·
          {{ m.estado === 'abierto' ? 'Abierto' : 'Cerrado' }}
        </span>
      }
      <span class="texto-suave hora">{{ horaEt() }} ET · {{ horaBogota() }} Bogotá</span>
    </div>
    @if (sesion.usuario(); as u) {
      <div class="usuario">
        <!-- TODO(CMP-02): contador y toasts desde /ws (ms13). -->
        <button class="boton" type="button" aria-label="Avisos">
          Avisos <span class="contador">0</span>
        </button>
        <a class="perfil" [routerLink]="rutaPerfil()" aria-label="Mi cuenta">
          <span class="avatar" aria-hidden="true">{{ iniciales() }}</span>
          <span class="nombre">{{ u.nombre }}</span>
        </a>
        <button class="boton boton--texto" type="button" (click)="salir()">Salir</button>
      </div>
    }
  `,
  styles: `
    :host {
      position: sticky;
      top: 0;
      z-index: 15;
      display: flex;
      align-items: center;
      gap: 12px;
      height: var(--barra-alto);
      padding: 0 20px;
      background: rgb(16 37 31 / 70%);
      border-bottom: 1px solid var(--border-default);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
    }
    .mercados {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      overflow: hidden;
    }
    .hora {
      font-size: 0.8rem;
      white-space: nowrap;
    }
    .perfil {
      display: flex;
      align-items: center;
      gap: 10px;
      color: inherit;
      text-decoration: none;
    }
    .usuario {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .contador {
      padding: 0 6px;
      border-radius: 999px;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      color: var(--primario-texto);
      font-size: 0.7rem;
    }
    .avatar {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      box-shadow: 0 0 18px var(--glow-green);
      color: var(--primario-texto);
      font-size: 0.75rem;
      font-weight: 700;
    }
    .menu {
      display: none;
      font-size: 1.2rem;
    }
    @media (max-width: 768px) {
      :host {
        padding: 0 12px;
      }
      .menu {
        display: inline-flex;
      }
      .hora,
      .nombre,
      .mercados .pastilla {
        display: none;
      }
    }
  `,
})
export class BarraSuperior {
  protected readonly sesion = inject(Sesion);
  protected readonly mercados = inject(Mercados);
  private readonly reloj = inject(Reloj);
  private readonly router = inject(Router);
  private readonly autenticacion = inject(Autenticacion);

  readonly abrirMenu = output<void>();

  protected readonly horaEt = computed(() => horaEn(this.reloj.ahora(), 'America/New_York'));
  protected readonly horaBogota = computed(() => horaEn(this.reloj.ahora(), 'America/Bogota'));
  protected readonly rutaPerfil = computed(() => {
    const rol = this.sesion.usuario()?.rol ?? 'inversionista';
    return RUTA_INICIAL[rol].split('/').slice(0, 2).join('/') + '/perfil';
  });
  protected readonly iniciales = computed(() =>
    (this.sesion.usuario()?.nombre ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join(''),
  );

  protected salir(): void {
    this.autenticacion
      .cerrarSesion()
      .subscribe(() => this.router.navigate(['/login'], { queryParams: { aviso: 'salida' } }));
  }
}
