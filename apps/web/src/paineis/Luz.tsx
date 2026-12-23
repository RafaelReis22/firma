import type { Luz as TipoDeLuz } from '@firma/contrato';

/** O globo da mesa, em miniatura. A frase ao lado diz o mesmo em texto. */
export const Luz = ({ luz }: { luz: TipoDeLuz }) => <span className={`luz luz--${luz}`} aria-hidden="true" />;
