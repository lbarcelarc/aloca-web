import { describe, expect, it } from 'vitest';
import { requireId, toId } from './id';

describe('toId', () => {
  it('converte o texto que vem da rota, do select e do armazenamento', () => {
    expect(toId('42')).toBe(42);
    expect(toId('1')).toBe(1);
    expect(toId(42)).toBe(42);
  });

  /**
   * Pelo negativo, e é o ponto da função: o que NÃO é id vira `null` em vez
   * de virar número por coerção da linguagem.
   */
  it('não inventa id a partir do que não é id', () => {
    // `Number('')` é 0 — um id plausível que apagaria a coisa errada.
    expect(toId('')).toBeNull();
    expect(toId(null)).toBeNull();
    expect(toId(undefined)).toBeNull();
    // O uuid guardado antes da migração não aponta para nada.
    expect(toId('3f1c2b7e-9a44-4d0e-8f2a-1c5b7e9a4400')).toBeNull();
    expect(toId('abc')).toBeNull();
    expect(toId('42x')).toBeNull();
    // `Number(' 42 ')` é 42; aqui espaço não é id.
    expect(toId(' 42 ')).toBeNull();
    // Id é inteiro: '4.2' não é.
    expect(toId('4.2')).toBeNull();
    expect(toId(4.2)).toBeNull();
    expect(toId('-1')).toBeNull();
    expect(toId(0)).toBeNull();
  });

  it('requireId estoura em vez de devolver zero ou NaN', () => {
    expect(requireId('42')).toBe(42);
    expect(() => requireId('')).toThrow();
    expect(() => requireId(null)).toThrow();
    expect(() => requireId('uuid-antigo')).toThrow();
  });
});
