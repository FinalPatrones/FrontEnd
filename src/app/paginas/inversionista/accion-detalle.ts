import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { Cotizaciones } from '../../core/cotizaciones';
import { EstadoOrden } from '../../core/modelos';
import { horaEn } from '../../core/reloj';

type Rango = '1D' | '1S' | '1M' | '6M' | '1A';

interface FichaActivo {
  empresa: string;
  mercado: string;
  sector: string;
  capitalizacion: number;
}

interface Vela {
  etiqueta: string;
  apertura: number;
  maximo: number;
  minimo: number;
  cierre: number;
  volumen: number;
}

interface VelaGrafica {
  indice: number;
  x: number;
  ancho: number;
  mechaAlta: number;
  mechaBaja: number;
  cuerpoY: number;
  cuerpoAlto: number;
  volumenY: number;
  volumenAlto: number;
  sube: boolean;
}

interface Grafica {
  velas: VelaGrafica[];
  lineas: { y: number; valor: number }[];
  etiquetas: { x: number; texto: string }[];
  maximo: number;
  minimo: number;
  apertura: number;
}

interface OrdenActiva {
  tipo: string;
  detalle: string;
  estado: EstadoOrden;
}

const RANGOS: Rango[] = ['1D', '1S', '1M', '6M', '1A'];

const NOMBRES_RANGO: Record<Rango, string> = {
  '1D': 'Último día',
  '1S': 'Última semana',
  '1M': 'Último mes',
  '6M': 'Últimos 6 meses',
  '1A': 'Último año',
};

const CONFIG_RANGOS: Record<Rango, { cantidad: number; volatilidad: number; inicio: number }> = {
  '1D': { cantidad: 26, volatilidad: 0.0025, inicio: 1 },
  '1S': { cantidad: 35, volatilidad: 0.004, inicio: 0.96 },
  '1M': { cantidad: 22, volatilidad: 0.008, inicio: 0.92 },
  '6M': { cantidad: 26, volatilidad: 0.015, inicio: 0.82 },
  '1A': { cantidad: 52, volatilidad: 0.02, inicio: 0.7 },
};

const FICHAS: Record<string, FichaActivo> = {
  AAPL: {
    empresa: 'Apple Inc.',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.71e12,
  },
  MSFT: {
    empresa: 'Microsoft Corporation',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.81e12,
  },
  NVDA: {
    empresa: 'NVIDIA Corporation',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.16e12,
  },
  GOOGL: {
    empresa: 'Alphabet Inc.',
    mercado: 'NASDAQ',