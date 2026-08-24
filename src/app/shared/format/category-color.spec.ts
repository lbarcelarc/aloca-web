import { describe, expect, it } from 'vitest';
import { CATEGORY_PALETTE, categoryColor, suggestCategoryColor } from './category-color';

describe('categoryColor', () => {
  it('respeita a cor gravada na API', () => {
    expect(categoryColor({ id: 'a', color: '#123456' })).toBe('#123456');
  });

  it('sem cor gravada, responde da paleta — e nunca cinza', () => {
    // As categorias semeadas no cadastro nascem sem cor, e a tela mostrava
    // cinza para todas elas: ausência com aparência de escolha.
    const cor = categoryColor({ id: 'sem-cor', color: null });

    expect(CATEGORY_PALETTE).toContain(cor);
  });

  it('a cor derivada é ESTÁVEL — a mesma categoria não muda de cor', () => {
    // Cor sorteada a cada render seria pior que nenhuma: o olho passa a
    // associar categoria a cor e erraria.
    const primeira = categoryColor({ id: 'abc-123', color: null });
    const segunda = categoryColor({ id: 'abc-123', color: null });

    expect(segunda).toBe(primeira);
  });

  it('ids diferentes tendem a cores diferentes', () => {
    const cores = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => categoryColor({ id, color: null })),
    );

    expect(cores.size).toBeGreaterThan(1);
  });
});

describe('suggestCategoryColor', () => {
  it('sugere uma cor ainda não usada', () => {
    const usadas = CATEGORY_PALETTE.slice(0, 3).map((color, i) => ({ id: `c${i}`, color }));

    expect(usadas.map((c) => c.color)).not.toContain(suggestCategoryColor(usadas));
  });

  it('sem categoria nenhuma, começa pela primeira da paleta', () => {
    expect(suggestCategoryColor([])).toBe(CATEGORY_PALETTE[0]);
  });

  it('com a paleta inteira usada, reaproveita a menos usada', () => {
    // Duas do primeiro tom, uma de cada um dos demais: a sugestão não pode ser
    // o tom repetido.
    const usadas = [
      { id: 'x', color: CATEGORY_PALETTE[0] },
      ...CATEGORY_PALETTE.map((color, i) => ({ id: `c${i}`, color })),
    ];

    expect(suggestCategoryColor(usadas)).not.toBe(CATEGORY_PALETTE[0]);
  });
});

describe('paleta', () => {
  /**
   * O contraste e a distância perceptual foram MEDIDOS ao escolher a paleta
   * (ver o docblock do módulo). Este teste trava o que aquela medição
   * garantiu: mexer numa cor sem refazer a conta quebra aqui.
   */
  it('nenhuma cor se repete', () => {
    expect(new Set(CATEGORY_PALETTE).size).toBe(CATEGORY_PALETTE.length);
  });

  it('todas passam de 3:1 sobre o cartão nos dois temas', () => {
    const canal = (c: number) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const lum = (hex: string) => {
      const n = hex.replace('#', '');
      const [r, g, b] = [0, 2, 4].map((i) => canal(parseInt(n.slice(i, i + 2), 16)));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contraste = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };

    for (const cor of CATEGORY_PALETTE) {
      expect(contraste(cor, '#ffffff'), `${cor} no tema claro`).toBeGreaterThanOrEqual(3);
      expect(contraste(cor, '#171a21'), `${cor} no tema escuro`).toBeGreaterThanOrEqual(3);
    }
  });
});
