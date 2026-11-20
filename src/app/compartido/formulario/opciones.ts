import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { OpcionSelector } from './selector';

/** Elemento de catálogo con su nombre como clave de traducción (p. ej. PAISES). */
export interface ElementoCatalogo<T extends string = string> {
  codigo: T;
  nombre: string;
}

/**
 * Convierte un catálogo en opciones de `aud-selector`, traducidas al idioma activo:
 *
 * - `paises | opciones` → `{ valor: codigo, etiqueta: nombre traducido }`.
 * - `estados | opciones: 'anomalias.estado.'` → cada texto con ese prefijo, traducido.
 * - `estados | opciones: null` → el texto tal cual, sin traducir.
 * - El tercer argumento agrega al inicio la opción vacía (`''`) con esa etiqueta.
 *
 * Es impuro para seguir el cambio de idioma, pero solo recalcula cuando cambian la lista,
 * los argumentos o el idioma.
 */
@Pipe({ name: 'opciones', pure: false })
export class OpcionesPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);
  private anterior: {
    items: readonly unknown[];
    prefijo: string | null | undefined;
    todos: string | null | undefined;
    idioma: string;
    resultado: OpcionSelector<string>[];
  } | null = null;

  transform<T extends string>(
    items: readonly (ElementoCatalogo<T> | T)[] | null | undefined,
    prefijo?: string | null,
  ): OpcionSelector<T>[];
  /** Con `todos`, la opción vacía forma parte del tipo del valor. */
  transform<T extends string>(
    items: readonly (ElementoCatalogo<T> | T)[] | null | undefined,
    prefijo: string | null,
    todos: string,
  ): OpcionSelector<T | ''>[];
  transform<T extends string>(
    items: readonly (ElementoCatalogo<T> | T)[] | null | undefined,
    prefijo?: string | null,
    todos?: string | null,
  ): OpcionSelector<T | ''>[] {
    const lista = items ?? [];
    const idioma = this.transloco.getActiveLang();
    const a = this.anterior;
    if (
      a &&
      a.items === lista &&
      a.prefijo === prefijo &&
      a.todos === todos &&
      a.idioma === idioma
    ) {
      return a.resultado as OpcionSelector<T | ''>[];
    }
    const t = (clave: string) => this.transloco.translate(clave);
    const resultado: OpcionSelector<T | ''>[] = lista.map((i) =>
      typeof i === 'string'
        ? { valor: i, etiqueta: prefijo === null ? i : t(`${prefijo ?? ''}${i}`) }
        : { valor: i.codigo, etiqueta: t(i.nombre) },
    );
    if (todos) {
      // La opción vacía ("todos") solo se usa con filtros de texto, donde '' es válido.
      resultado.unshift({ valor: '', etiqueta: t(todos) });
    }
    this.anterior = { items: lista, prefijo, todos, idioma, resultado };
    return resultado;
  }
}
