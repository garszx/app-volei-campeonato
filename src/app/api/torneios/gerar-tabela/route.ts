import { NextResponse } from 'next/server';
import { supabase } from '../../../../supabase';
import { TimeDb } from '../../../../types/torneio';

const LETRAS_GRUPOS = ['A', 'B', 'C', 'D'];

export async function POST(request: Request) {
  try {
    const { torneioId, qtdGrupos } = await request.json();

    if (!torneioId) {
      return NextResponse.json({ error: 'Falta a ID do torneio' }, { status: 400 });
    }

    const { data: torneio } = await supabase.from('torneios').select('regras').eq('id', torneioId).single();
    const { data: times } = await supabase.from('times').select('*').eq('torneio_id', torneioId);

    if (!torneio || !times || times.length < 2) {
      return NextResponse.json({ error: 'Mínimo de 2 times necessários' }, { status: 400 });
    }

    const regras = torneio.regras || {};
    const timesBase = times as TimeDb[];

    // Define quantidade de grupos (0 = só mata-mata, 1 = único, 2..4 = grupos A..D)
    const gruposSolicitados =
      typeof qtdGrupos === 'number'
        ? qtdGrupos
        : typeof regras.qtdGrupos === 'number'
        ? regras.qtdGrupos
        : timesBase.length >= 6
        ? 2
        : 1;

    // Modo Só Mata-Mata (sem fase de grupos)
    if (gruposSolicitados === 0) {
      await Promise.all(
        timesBase.map((t) => supabase.from('times').update({ chave: 'U' }).eq('id', t.id).then())
      );
      await supabase.from('torneios').update({ status: 'mata_mata' }).eq('id', torneioId);
      return NextResponse.json({ sucesso: true, modo: 'mata_mata' });
    }

    // Garante que cada grupo tenha pelo menos 2 times
    const numGrupos = Math.max(1, Math.min(gruposSolicitados, 4, Math.floor(timesBase.length / 2)));

    // Embaralha os times
    const timesSorteados = [...timesBase];
    for (let i = timesSorteados.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [timesSorteados[i], timesSorteados[j]] = [timesSorteados[j], timesSorteados[i]];
    }

    const updatesTimes: PromiseLike<unknown>[] = [];

    const gerarConfrontos = (grupoTimes: TimeDb[]) => {
      const lista = [...grupoTimes];
      if (lista.length % 2 !== 0) lista.push({ id: 'folga', nome: 'FOLGA' } as unknown as TimeDb);
      const confrontos: [TimeDb, TimeDb][] = [];
      for (let r = 0; r < lista.length - 1; r++) {
        for (let i = 0; i < lista.length / 2; i++) {
          const t1 = lista[i];
          const t2 = lista[lista.length - 1 - i];
          if (t1.id !== 'folga' && t2.id !== 'folga') confrontos.push([t1, t2]);
        }
        const ultimo = lista.pop()!;
        lista.splice(1, 0, ultimo);
      }
      if (regras.turno === 'ida_volta') {
        const tamanho = confrontos.length;
        for (let i = 0; i < tamanho; i++) confrontos.push([confrontos[i][1], confrontos[i][0]]);
      }
      return confrontos;
    };

    const confrontosFinais: [TimeDb, TimeDb][] = [];

    if (numGrupos === 1) {
      timesSorteados.forEach((t) =>
        updatesTimes.push(supabase.from('times').update({ chave: 'U' }).eq('id', t.id).then())
      );
      confrontosFinais.push(...gerarConfrontos(timesSorteados));
    } else {
      // Distribuição equilibrada entre 2, 3 ou 4 grupos (ex: 9 times -> 3,3,3; 12 times -> 3,3,3,3 ou 4,4,4)
      const grupos: TimeDb[][] = Array.from({ length: numGrupos }, () => []);
      timesSorteados.forEach((t, idx) => {
        const gIdx = idx % numGrupos;
        grupos[gIdx].push(t);
        updatesTimes.push(
          supabase.from('times').update({ chave: LETRAS_GRUPOS[gIdx] }).eq('id', t.id).then()
        );
      });

      // Intercala os jogos entre os grupos para dar descanso às equipes
      const listasConfrontos = grupos.map((g) => gerarConfrontos(g));
      const maxLen = Math.max(...listasConfrontos.map((c) => c.length));
      for (let i = 0; i < maxLen; i++) {
        for (let g = 0; g < numGrupos; g++) {
          if (listasConfrontos[g][i]) {
            confrontosFinais.push(listasConfrontos[g][i]);
          }
        }
      }
    }

    await Promise.all(updatesTimes);

    const [horaStr, minStr] = (regras.horarioInicio || '08:00').split(':');
    let minAtual = parseInt(horaStr) * 60 + parseInt(minStr);

    const novasPartidas = confrontosFinais.map((par, index) => {
      const h = Math.floor(minAtual / 60) % 24;
      const m = minAtual % 60;
      minAtual += regras.intervaloMinutos || 45;
      return {
        torneio_id: torneioId,
        fase: 'grupos',
        status: 'pendente',
        horario: `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`,
        time_a_id: par[0].id,
        time_b_id: par[1].id,
        ordem: index + 1,
      };
    });

    await supabase.from('partidas').insert(novasPartidas);
    await supabase.from('torneios').update({ status: 'fase_grupos' }).eq('id', torneioId);

    return NextResponse.json({ sucesso: true, numGrupos });
  } catch (error) {
    console.error('Erro na API de gerar tabela (Supabase):', error);
    return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 });
  }
}