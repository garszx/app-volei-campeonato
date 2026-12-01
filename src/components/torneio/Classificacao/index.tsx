import Image from 'next/image';
import { Regras, TimeDb } from '../../../types/torneio';
import styles from './Classificacao.module.css';

interface ClassificacaoProps {
  abaAtiva: string;
  timesClassificacao: TimeDb[];
  regras: Regras | null;
}

export default function Classificacao({ abaAtiva, timesClassificacao, regras }: ClassificacaoProps) {
  if (abaAtiva !== 'classificacao') return null;

  // Descobre automaticamente todas as chaves existentes (U, A, B, C, D...)
  const chavesUnicas = Array.from(
    new Set(timesClassificacao.map((t) => t.chave || 'U'))
  ).sort((a, b) => {
    if (a === 'U') return -1;
    if (b === 'U') return 1;
    return a.localeCompare(b);
  });

  const renderTabela = (chaveKey: string, timesParaRender: TimeDb[], titulo: string) => (
    <div key={chaveKey} className={styles.tableCard}>
      <h3 className={styles.tableTitle}>{titulo}</h3>
      <div className={styles.tableWrapper}>
        <div className={styles.tableContainer}>
          <table className={styles.tableClassificacao}>
            <thead>
              <tr>
                <th>Pos</th>
                <th className={styles.textLeft}>Time</th>
                {regras?.sistemaClassificacao === 'sistema_pontos' ? <th>Pts</th> : <th>Vit</th>}
                <th>Sets (V-P)</th>
                <th>Set Avg</th>
                <th>Pts Avg</th>
              </tr>
            </thead>
            <tbody>
              {timesParaRender.map((time, index) => {
                const valorPrincipal = time.pontos_classificacao || 0;

                return (
                  <tr key={time.id}>
                    <td className={styles.rank}>{index + 1}º</td>
                    <td>
                      <div className={styles.teamCell}>
                        {regras?.mostrarLogos && (
                          <div className={styles.escudoWrapperClassif}>
                            <Image src={time.escudoUrl} alt="Escudo" width={30} height={30} className={styles.imageContain} />
                          </div>
                        )}
                        {time.nome}
                      </div>
                    </td>
                    <td className={styles.pontosClassificacao}>{valorPrincipal}</td>
                    <td className={styles.vitorias}>{time.sets_vencidos || 0} - {time.sets_perdidos || 0}</td>
                    <td className={styles.boldText}>{(time.sets_average || 0).toFixed(2).replace('.00', '')}</td>
                    <td className={styles.boldText}>{(time.points_average || 0).toFixed(2).replace('.00', '')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`${styles.showOnPrint} ${styles.printPageBreak}`}>
      <h2 className={`${styles.hideOnScreen} ${styles.printTitle}`}>Classificação Final</h2>
      <div className={styles.centerContainer}>
        {chavesUnicas.map((chave) => {
          const timesDoGrupo = timesClassificacao.filter((t) => (t.chave || 'U') === chave);
          if (timesDoGrupo.length === 0) return null;

          const titulo =
            chave === 'U'
              ? '🏆 Classificação Geral (Chave Única)'
              : `🏆 Classificação - Grupo ${chave}`;

          return renderTabela(chave, timesDoGrupo, titulo);
        })}

        <p className={styles.rodapeAviso}>
          - Desempates baseados no Artigo 19º: 1º Pontos/Vitórias, 2º Set Average, 3º Point Average.
        </p>
      </div>
    </div>
  );
}