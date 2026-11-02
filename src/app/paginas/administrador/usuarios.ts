import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FocoLuz, Revelar } from '../../compartido/efectos';

interface UsuarioInterno {
  nombre: string;
  correo: string;
  rol: string;
  estado: 'Activo' | 'Inactivo';
}

@Component({
  selector: 'aud-usuarios-administrador',
  imports: [FormsModule, RouterLink, FocoLuz, Revelar],
  template: `
    <div class="cabecera" audRevelar>
      <div class="cabecera-izq">
        <h1>Usuarios internos y roles</h1>
      </div>
    </div>

    <div class="filtros" audRevelar>
      <input class="filtro-input" type="text" placeholder="Nombre o correo" />
      <select class="filtro-select">
        <option value="Todos">Todos</option>
        <option value="Administrador">Administrador</option>
        <option value="Comisionista">Comisionista · AMV</option>
        <option value="Oficial">Oficial de cumplimiento</option>
        <option value="Junta">Junta directiva</option>
      </select>
      <select class="filtro-select">
        <option value="Activos" selected>Activos</option>
        <option value="Inactivos">Inactivos</option>
        <option value="Todos">Todos</option>
      </select>
    </div>

    <div class="contenido-grid" audRevelar>
      <section class="tabla-seccion">
        <div class="tabla-contenedor">
          <table class="tabla">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (usuario of usuarios; track usuario.correo) {
                <tr>
                  <td>
                    <div class="usuario-info">
                      <div class="usuario-nombre">{{ usuario.nombre }}</div>
                      <div class="usuario-correo texto-suave">{{ usuario.correo }}</div>
                    </div>
                  </td>
                  <td>{{ usuario.rol }}</td>
                  <td>
                    <span
                      class="estado-badge"
                      [class.estado-badge--activo]="usuario.estado === 'Activo'"
                      [class.estado-badge--inactivo]="usuario.estado === 'Inactivo'"
                    >
                      {{ usuario.estado }}
                    </span>
                  </td>
                  <td>
                    <div class="acciones-grupo">
                      <button class="boton boton--texto" type="button">Cambiar rol</button>
                      <button class="boton boton--texto" type="button">
                        {{ usuario.estado === 'Activo' ? 'Desactivar' : 'Activar' }}
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="aviso-restriccion">No puedes desactivar al último administrador activo.</div>
      </section>

      <aside class="formulario-seccion">
        <div class="formulario-card" audFocoLuz>
          <h2>Nuevo usuario interno</h2>
          <form>
            <label class="campo">
              <span class="campo-etiqueta">Nombre completo</span>
              <input type="text" class="campo-input" value="María Fernanda Torres" />
            </label>
            <label class="campo">
              <span class="campo-etiqueta">Correo</span>
              <input type="email" class="campo-input" value="maria@accionesud.co" />
            </label>
            <label class="campo">
              <span class="campo-etiqueta">Rol</span>
              <select class="campo-select">
                <option value="Comisionista" selected>Comisionista</option>
                <option value="Oficial">Oficial de cumplimiento</option>
                <option value="Junta">Junta directiva</option>
                <option value="Administrador">Administrador</option>
              </select>
            </label>
            <label class="campo">
              <span class="campo-etiqueta">Certificación (solo comisionistas)</span>
              <input type="text" class="campo-input" value="AMV-2024-08812" />
            </label>
            <button class="boton boton--primario boton--completo" type="button">
              Crear usuario
            </button>
          </form>
        </div>
      </aside>
    </div>
  `,
  styles: [
    `
      .cabecera {
        margin-bottom: 24px;
      }
      .filtros {
        display: flex;
        gap: 12px;
        margin-bottom: 24px;
        flex-wrap: wrap;
        padding: 12px;
        background: rgb(17 37 31 / 48%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .filtro-input {
        flex: 1;
        min-width: 250px;
        padding: 8px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .filtro-select {
        padding: 8px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .filtro-input:focus-visible,
      .filtro-select:focus-visible {
        outline: none;
        border-color: var(--border-active);
        box-shadow: 0 0 0 3px var(--glow-green);
      }
      .contenido-grid {
        display: grid;
        grid-template-columns: 2fr 1fr;
        gap: 24px;
        align-items: start;
      }
      .tabla-seccion {
        background: rgb(17 37 31 / 58%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        overflow: hidden;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .tabla-contenedor {
        overflow-x: auto;
      }
      .tabla {
        width: 100%;
        border: none;
      }
      .tabla thead {
        background: rgb(23 55 45 / 55%);
      }
      .tabla th,
      .tabla td {
        padding: 12px 16px;
        border-bottom: 1px solid var(--border-default);
        text-align: left;
      }
      .tabla tbody tr:last-child td {
        border-bottom: none;
      }
      .usuario-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .usuario-nombre {
        font-weight: 600;
      }
      .usuario-correo {
        font-size: 0.875rem;
      }
      .estado-badge {
        display: inline-flex;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .estado-badge--activo {
        background: rgba(52, 211, 153, 0.12);
        color: var(--positivo);
      }
      .estado-badge--inactivo {
        background: rgb(169 201 190 / 10%);
        color: var(--texto-suave);
      }
      .acciones-grupo {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .aviso-restriccion {
        padding: 12px 16px;
        background: rgba(248, 113, 113, 0.12);
        color: var(--negativo);
        border-top: 1px solid var(--border-default);
        font-size: 0.875rem;
      }
      .formulario-seccion {
        position: sticky;
        top: 24px;
      }
      .formulario-card {
        background: rgb(17 37 31 / 58%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        padding: 20px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .formulario-card h2 {
        margin: 0 0 16px 0;
        font-size: 1.125rem;
      }
      .formulario-card form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .campo {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .campo-etiqueta {
        color: var(--texto-suave);
        font-size: 0.875rem;
      }
      .campo-input,
      .campo-select {
        padding: 8px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .campo-input:focus-visible,
      .campo-select:focus-visible {
        outline: none;
        border-color: var(--border-active);
        box-shadow: 0 0 0 3px var(--glow-green);
      }
      .boton--completo {
        width: 100%;
        margin-top: 8px;
      }
      @media (max-width: 968px) {
        .contenido-grid {
          grid-template-columns: 1fr;
        }
        .formulario-seccion {
          position: static;
        }
      }
    `,
  ],
})
export class UsuariosAdministrador {
  usuarios: UsuarioInterno[] = [
    {
      nombre: 'Andrés Rojas',
      correo: 'andres@accionesud.co',
      rol: 'Comisionistá · AMV',
      estado: 'Activo',
    },
    {
      nombre: 'Camila Díaz',
      correo: 'camila@accionesud.co',
      rol: 'Oficial de cumplimiento',
      estado: 'Activo',
    },
    {
      nombre: 'Juan Pérez',
      correo: 'juan@accionesud.co',
      rol: 'Junta directiva',
      estado: 'Activo',
    },
    {
      nombre: 'Mario Silva',
      correo: 'mario@accionesud.co',
      rol: 'Comisionistá · AMV',
      estado: 'Inactivo',
    },
    {
      nombre: 'Admin Plataforma',
      correo: 'admin@accionesud.co',
      rol: 'Administrador',
      estado: 'Activo',
    },
  ];
}
