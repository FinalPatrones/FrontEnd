import { formatDate, formatNumber } from '@angular/common';
import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Idioma } from '../core/idioma';

/**
 * Como `| number` de Angular, pero con el formato del idioma activo:
 * 12.480,50 en español y 12,480.50 en inglés. Impuro para seguir el cambio de idioma.
 */
@Pipe({ name: 'numero', pure: false })
export class Numero implements PipeTransform {
  private readonly idioma = inject(Idioma);

  transform(valor: number | null | undefined, digitos?: string): string | null {
    return valor == null || !Number.isFinite(valor)
      ? null
      : formatNumber(valor, this.idioma.locale(), digitos);
  }
}

/** Como `| date` de Angular, con los nombres de meses y días del idioma activo. */
@Pipe({ name: 'fecha', pure: false })
export class Fecha implements PipeTransform {
  private readonly idioma = inject(Idioma);

  transform(
    valor: string | number | Date | null | undefined,
    formato = 'mediumDate',
    zona?: string,
  ): string | null {
    return valor == null || valor === ''
      ? null
      : formatDate(valor, formato, this.idioma.locale(), zona);
  }
}

/** Claves traducidas y unidas: ['cat.rol.ADMINISTRADOR', …] → "Administrador, Comisionista". */
@Pipe({ name: 'lista', pure: false })
export class Lista implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(claves: readonly string[] | null | undefined, separador = ', '): string {
    return (claves ?? []).map((c) => this.transloco.translate(c)).join(separador);
  }
}
