/**
 * Venta proyectada del SIM (4-dic-2026, TASK-2026-12-04-013): resumen y avisos.
 *
 * Módulo PURO (lo comparten la pantalla y la corrida programada). Dice qué
 * empresas tomaron la venta proyectada del SIM, cuáles van en 0 porque el SIM
 * vino vacío, cuáles siguen con la fórmula del aplicativo (base sin las columnas
 * del SIM) y si el dato del SIM viene más atrasado que nuestro corte.
 *
 * Nunca bloquea: es un AVISO.
 */
import type { FuenteVenta, Parametro } from './engine';

/** Empresas sin venta propia: el SIM no las trae y no se espera (Prisma: Colocación derivada). */
export const SIN_VENTA_SIM: readonly string[] = ['Prisma'];

export interface ResumenVentaSim {
  /** Empresas cuya venta proyectada es la del SIM. */
  conSim: string[];
  /** Empresas en las que el SIM vino vacío: su venta proyectada va en 0. */
  sinDatoSim: string[];
  /** Empresas con la fórmula del aplicativo (la base aún no tiene las columnas del SIM). */
  aplicativo: string[];
  /** Empresas con venta del SIM cuyo corte es anterior a nuestro corte. */
  atrasadas: { empresa: string; corteSim: string }[];
  /** Avisos legibles (vacío si todo vino del SIM y al día). */
  avisos: string[];
}

export function resumenVentaSim(
  fuente: Record<string, FuenteVenta> | undefined,
  params: Record<string, Parametro>,
  empresas: readonly string[],
  corte: string | null | undefined,
): ResumenVentaSim {
  const conSim: string[] = [];
  const sinDatoSim: string[] = [];
  const aplicativo: string[] = [];
  const atrasadas: { empresa: string; corteSim: string }[] = [];
  for (const e of empresas) {
    if (SIN_VENTA_SIM.includes(e)) continue;
    const f = fuente?.[e] ?? 'aplicativo';
    if (f === 'SIM') {
      conSim.push(e);
      const cs = params[e]?.ventaSimCorte;
      if (cs && corte && cs.slice(0, 10) < corte.slice(0, 10)) atrasadas.push({ empresa: e, corteSim: cs.slice(0, 10) });
    } else if (f === 'SIM_SIN_DATO') {
      sinDatoSim.push(e);
    } else {
      aplicativo.push(e);
    }
  }
  const avisos: string[] = [];
  if (sinDatoSim.length)
    avisos.push(
      `Sin ninguna venta proyectada del SIM este mes para ${sinDatoSim.join(', ')}: su venta proyectada va en 0 ` +
        '(y lo que depende de la venta también).',
    );
  if (aplicativo.length)
    avisos.push(
      `Sin columnas de la venta del SIM para ${aplicativo.join(', ')}: se usó la fórmula del aplicativo.`,
    );
  if (atrasadas.length)
    avisos.push(
      'Venta del SIM atrasada (nuestro corte es ' +
        (corte ?? '').slice(0, 10) +
        '): se usa la última venta buena del SIM en ' +
        atrasadas.map((a) => `${a.empresa} (al ${a.corteSim})`).join(', ') +
        '. Revisar el flujo de ventas del SIM y actualizar cuando se corrija.',
    );
  return { conSim, sinDatoSim, aplicativo, atrasadas, avisos };
}
