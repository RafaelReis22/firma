const ehCaminho = (alvo: string) => !/^#|\s/.test(alvo) && /[/.]/.test(alvo);

/** Separa o caminho da frase para que, sem espaço, suma a pasta e fique o nome do arquivo. */
export function Frase({ texto, alvo }: { texto: string; alvo: string | null }) {
  if (alvo === null || !ehCaminho(alvo) || !texto.endsWith(alvo)) return <span className="frase"><span className="frase__acao">{texto}</span></span>;
  const corte = Math.max(0, alvo.lastIndexOf('/'));
  return (
    <span className="frase" title={texto}>
      <span className="frase__verbo">{texto.slice(0, -alvo.length)}</span>
      {corte > 0 && <span className="frase__pasta">{alvo.slice(0, corte)}</span>}
      <span className="frase__arquivo">{alvo.slice(corte)}</span>
    </span>
  );
}
