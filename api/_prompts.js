// Prompts e parâmetros que o Abacaxy entrega pronto ao Muse do cliente.
// O cliente NUNCA escreve prompt: ele só escolhe nicho, público, voz, duração e estilo.

// Nichos: tom, estrutura e cuidados de cada um.
const NICHOS = {
  'historias-misterios': { nome: 'Histórias e mistérios', tom: 'narrativo, com suspense crescente e linguagem simples', gancho: 'abra com o momento mais intrigante da história e só depois volte ao começo', cuidado: 'separe fato documentado de lenda ou hipótese; diga quando algo não é confirmado', thumb: 'rosto ou objeto marcante em primeiro plano, fundo escuro, 2 a 4 palavras grandes' },
  'resumo-livros': { nome: 'Resumo de livros', tom: 'didático e envolvente, como um amigo que leu o livro e conta o essencial', gancho: 'comece pela ideia do livro que mais muda a vida de quem assiste', cuidado: 'não invente citações; quando citar, use só frases que você tem certeza que estão no livro e diga o capítulo', thumb: 'capa do livro ou o tema dela de forma simples, título curto e uma promessa clara' },
  'curiosidades-ciencia': { nome: 'Curiosidades e ciência', tom: 'leve, curioso, com exemplos do dia a dia', gancho: 'abra com uma pergunta que o público nunca pensou em fazer', cuidado: 'números e dados só se forem conhecidos e verificáveis; na dúvida, fale de forma geral', thumb: 'um elemento visual impactante e uma pergunta de no máximo 4 palavras' },
  'fe-biblia': { nome: 'Fé e histórias bíblicas', tom: 'respeitoso, acolhedor e fiel ao texto bíblico', gancho: 'comece pela situação humana do personagem, que o público reconhece na própria vida', cuidado: 'cite livro, capítulo e versículo das passagens; não atribua à Bíblia o que ela não diz', thumb: 'cena bíblica em estilo de pintura, luz suave, título curto' },
  'infantil': { nome: 'Infantil (histórias para crianças)', tom: 'carinhoso, frases curtas, palavras fáceis, com uma lição no final', gancho: 'apresente o personagem e o problema dele logo no começo', cuidado: 'nada assustador, violento ou impróprio; conteúdo feito para crianças (marcado como conteúdo para crianças no YouTube)', thumb: 'personagem fofo e colorido, expressão clara, fundo claro, sem texto pequeno' },
  'financas': { nome: 'Finanças pessoais', tom: 'claro e prático, sem promessa de ganho', gancho: 'comece por um erro comum com dinheiro que quase todo mundo comete', cuidado: 'nunca prometa rendimento ou ganho; não recomende investimento específico; fale de educação financeira', thumb: 'objeto ligado a dinheiro e uma frase curta de alerta' },
  'outro': { nome: 'Outro nicho', tom: 'claro, envolvente e direto', gancho: 'abra com o ponto mais interessante do tema', cuidado: 'não invente fatos, números ou citações', thumb: 'um elemento central forte e um título de até 4 palavras' },
};

const PUBLICOS = {
  adultos: 'adultos de 25 a 55 anos',
  jovens: 'jovens de 16 a 24 anos',
  familias: 'pais e crianças assistindo juntos',
  maduros: 'pessoas acima de 55 anos',
};

const VOZES = {
  'masculina-grave': 'voz masculina grave, calma e firme',
  'masculina-jovem': 'voz masculina jovem e animada',
  'feminina-calma': 'voz feminina calma e acolhedora',
  'feminina-energetica': 'voz feminina enérgica e clara',
  'infantil-contadora': 'voz de contadora de histórias, doce e expressiva',
};

const ESTILOS = {
  'cinematografico': 'cinematográfico realista: imagens com luz dramática, movimentos lentos de câmera (Ken Burns), cores frias',
  'pintura': 'pintura a óleo clássica: cenas como quadros antigos, tons quentes',
  'animacao-2d': 'animação 2D colorida, traços simples e amigáveis',
  'documentario': 'documentário: fotos e vídeos de arquivo, mapas e textos na tela',
  'minimalista': 'minimalista: fundo liso, ícones e palavras-chave animadas',
};

// Formatos. Narração em português: cerca de 140 palavras por minuto.
const FORMATOS = {
  longo: { nome: 'Vídeo longo', minutos: 30, palavras_min: 140, bloco_palavras: 700, proporcao: '16:9 (1920x1080)' },
  short: { nome: 'Short / Reels', segundos: [40, 60], palavras: [95, 140], proporcao: '9:16 (1080x1920)' },
};

function blocosDoLongo(minutos) {
  const total = Math.round((minutos || 30) * FORMATOS.longo.palavras_min);
  return { total, blocos: Math.max(1, Math.round(total / FORMATOS.longo.bloco_palavras)) };
}

// Contexto do canal (vem das escolhas do onboarding).
function contexto(perfil, formato) {
  const n = NICHOS[perfil.nicho] || NICHOS.outro;
  const nichoNome = perfil.nicho === 'outro' && perfil.nicho_texto ? perfil.nicho_texto : n.nome;
  const pub = PUBLICOS[perfil.publico] || perfil.publico_texto || PUBLICOS.adultos;
  const linhas = [
    'Canal: ' + (perfil.canal_nome || 'canal do cliente'),
    'Nicho: ' + nichoNome,
    'Público: ' + pub + (perfil.publico_texto && PUBLICOS[perfil.publico] ? ' (' + perfil.publico_texto + ')' : ''),
    'Idioma: português do Brasil',
    'Tom: ' + n.tom,
    'Cuidado obrigatório: ' + n.cuidado,
  ];
  if (formato === 'short') linhas.push('Formato: Short/Reels vertical de 40 a 60 segundos');
  else linhas.push('Formato: vídeo longo de ' + (perfil.duracao_min || 30) + ' minutos, horizontal');
  return { texto: linhas.join('\n'), nicho: n, nichoNome };
}

const REGRA_GERAL = 'Regras: escreva só em português do Brasil. Não invente fatos, números, datas, citações ou fontes. Quando não tiver certeza de algo, diga que não é confirmado ou deixe de fora. Não prometa ganhos, curas ou resultados. Nada de conteúdo enganoso.';

// ---------- Prompts de cada etapa (Muse) ----------
const P = {
  sugestoes(perfil, jaPostados, jaPlanejados) {
    const c = contexto(perfil, perfil.formato === 'short' ? 'short' : 'longo');
    return {
      max_tokens: 1500,
      system: 'Você é o estrategista de conteúdo do Abacaxy. Sugere temas de vídeo para um canal do YouTube.\n' + REGRA_GERAL,
      user: c.texto + '\n\nVídeos que o canal JÁ POSTOU (não repita esses temas nem variações próximas):\n' + (jaPostados.length ? jaPostados.map((t) => '- ' + t).join('\n') : '(nenhum ainda)') +
        '\n\nTemas JÁ PLANEJADOS no Abacaxy (também não repita):\n' + (jaPlanejados.length ? jaPlanejados.map((t) => '- ' + t).join('\n') : '(nenhum)') +
        '\n\nSugira 8 temas novos para os próximos vídeos, pensando no que esse público procura e no que combina com o que o canal já fez. ' +
        'Responda SOMENTE com JSON válido, sem texto antes ou depois, no formato: {"temas":[{"tema":"...","por_que":"uma frase"}]}',
    };
  },
  pesquisa(perfil, video) {
    const c = contexto(perfil, video.formato);
    return {
      max_tokens: 2500,
      system: 'Você é o pesquisador do Abacaxy. Prepara o material de base para o roteirista.\n' + REGRA_GERAL,
      user: c.texto + '\n\nTema do vídeo: ' + video.tema + '\n\nFaça a pesquisa de base com o que você sabe com segurança:\n' +
        '1. Resumo do tema em 5 linhas.\n2. Os fatos principais (em tópicos), marcando com [verificar] tudo que não for amplamente documentado.\n' +
        '3. Personagens, lugares e datas importantes (só os que você tem certeza).\n4. Três ângulos possíveis para o vídeo e qual é o melhor para esse público.\n' +
        '5. O que NÃO dizer (mitos comuns, erros frequentes sobre o tema).\nEscreva em texto simples, organizado por esses números.',
    };
  },
  pauta(perfil, video, pesquisa) {
    const c = contexto(perfil, video.formato);
    const partes = video.formato === 'short' ? 1 : blocosDoLongo(perfil.duracao_min).blocos;
    return {
      max_tokens: 2000,
      system: 'Você é o pauteiro do Abacaxy. Transforma a pesquisa em um plano de vídeo que prende a atenção.\n' + REGRA_GERAL,
      user: c.texto + '\n\nTema: ' + video.tema + '\n\nPesquisa de base:\n' + String(pesquisa || '').slice(0, 9000) +
        '\n\nMonte a pauta. Gancho: ' + c.nicho.gancho + '. Divida o vídeo em exatamente ' + partes + ' parte(s) em ordem.' +
        ' Para a thumbnail siga: ' + c.nicho.thumb + '.' +
        '\nResponda SOMENTE com JSON válido: {"titulos":["3 opções de título com até 60 caracteres"],"gancho":"o que dizer nos primeiros 15 segundos","partes":[{"titulo":"...","pontos":["..."]}],"thumbnail":{"texto":"2 a 4 palavras","visual":"descrição da imagem"},"fechamento":"como terminar e chamar para o próximo vídeo"}',
    };
  },
  roteiroBloco(perfil, video, pauta, i, total, palavras, anterior) {
    const c = contexto(perfil, video.formato);
    const parte = (pauta.partes || [])[i] || { titulo: 'Parte ' + (i + 1), pontos: [] };
    const short = video.formato === 'short';
    const alvo = short ? '95 a 140 palavras (40 a 60 segundos falados)' : 'cerca de ' + palavras + ' palavras';
    return {
      max_tokens: short ? 900 : 3200,
      system: 'Você é o roteirista do Abacaxy. Escreve narração para ser LIDA EM VOZ ALTA por um narrador.\n' + REGRA_GERAL +
        '\nEscreva só o texto falado: sem títulos, sem marcações de cena, sem emojis, sem "[música]". Frases curtas, ritmo de conversa.',
      user: c.texto + '\n\nTema: ' + video.tema + '\nTítulo escolhido: ' + ((pauta.titulos || [])[0] || video.tema) +
        (i === 0 ? '\nComece com este gancho: ' + (pauta.gancho || '') : '') +
        '\n\nEscreva a parte ' + (i + 1) + ' de ' + total + ': "' + parte.titulo + '"\nPontos desta parte:\n' + (parte.pontos || []).map((p) => '- ' + p).join('\n') +
        (anterior ? '\n\nFinal da parte anterior (continue a partir daqui, sem repetir):\n"' + anterior.slice(-600) + '"' : '') +
        (i === total - 1 ? '\n\nEsta é a última parte. Termine assim: ' + (pauta.fechamento || 'convide para o próximo vídeo do canal') : '') +
        '\n\nTamanho: ' + alvo + '.',
    };
  },
  seo(perfil, video, pauta, roteiro, produtos) {
    const c = contexto(perfil, video.formato);
    return {
      max_tokens: 1800,
      system: 'Você é o especialista de SEO do YouTube no Abacaxy.\n' + REGRA_GERAL + '\nNão use clickbait enganoso: o título precisa corresponder ao que o vídeo entrega.',
      user: c.texto + '\n\nTema: ' + video.tema + '\nOpções de título da pauta: ' + (pauta.titulos || []).join(' | ') +
        '\n\nInício do roteiro:\n' + String(roteiro || '').slice(0, 2500) +
        (produtos && produtos.length ? '\n\nProdutos de afiliado REAIS da Shopee para citar no fim da descrição (use exatamente estes links, não crie outros):\n' + produtos.map((p) => '- ' + p.nome + ': ' + p.link).join('\n') : '\n\nNão coloque links na descrição.') +
        (video.formato === 'short' ? '\nÉ um Short: título com até 60 caracteres e inclua #shorts na descrição.' : '') +
        '\n\nResponda SOMENTE com JSON válido: {"titulo":"até 70 caracteres","descricao":"primeiras 2 linhas fortes, depois resumo do vídeo e capítulos se for longo","tags":["até 15 tags"],"hashtags":["3 hashtags"]}',
    };
  },
  assistente(estadoResumo) {
    return 'Você é o assistente do Abacaxy, uma ferramenta que produz vídeos para canais do YouTube usando o Muse do próprio cliente. ' +
      'Fale em português do Brasil, curto e simples, como um colega prestativo. Explique o que a ferramenta está fazendo e peça só o que falta. ' +
      'Use APENAS os dados do estado abaixo; se algo não está nele, diga que não está disponível. Nunca prometa visualizações, inscritos, monetização ou ganhos. ' +
      'Nunca peça para o cliente escrever prompts: os prompts são da ferramenta. Nunca peça senhas ou chaves no chat; conexões são feitas nos botões do passo a passo.\n\nEstado atual do cliente:\n' + JSON.stringify(estadoResumo);
  },
};

// ---------- Instruções para o agente do Muse do cliente (etapas que geram arquivo) ----------
function instrucaoAgente(etapa, perfil, video) {
  const s = video.saidas || {};
  const voz = VOZES[perfil.voz] || VOZES['masculina-grave'];
  const estilo = ESTILOS[perfil.estilo] || ESTILOS.cinematografico;
  const fmt = video.formato === 'short' ? FORMATOS.short : FORMATOS.longo;
  const regra = ' Quando terminar, chame abacaxy_entregar_etapa com o link https do arquivo. Se não conseguir, chame abacaxy_etapa_falhou explicando o motivo em uma frase. Não diga que terminou sem ter o arquivo.';
  if (etapa === 'audio') return 'Gere a narração em áudio (MP3) do roteiro abaixo com ' + voz + ', ritmo natural, sem música.' +
    (video.formato === 'short' ? ' Duração entre 40 e 60 segundos.' : ' Duração aproximada: ' + (perfil.duracao_min || 30) + ' minutos.') + regra;
  if (etapa === 'video') return 'Monte o vídeo (MP4, ' + fmt.proporcao + ') usando a narração entregue (link em entradas.audio_url). Estilo visual: ' + estilo +
    '. As imagens precisam acompanhar o que está sendo narrado em cada trecho do roteiro. Legendas grandes' + (video.formato === 'short' ? ' no centro da tela' : ' opcionais') + '. Sem marcas d\'água.' + regra;
  if (etapa === 'thumbnail') return 'Crie a thumbnail (PNG ou JPG, 1280x720, até 2 MB). Texto na imagem: "' + ((s.pauta || {}).thumbnail || {}).texto + '". Visual: ' + ((s.pauta || {}).thumbnail || {}).visual +
    '. Estilo: ' + estilo + '. Letras grandes e legíveis no celular.' + regra;
  // Etapas de publicação: quando o YouTube/Instagram do cliente foi conectado pelo próprio Muse (sem login no Abacaxy)
  const pub = ' Quando terminar, chame abacaxy_entregar_etapa com o link https do vídeo no YouTube (ou do Reels). Se não conseguir, chame abacaxy_etapa_falhou explicando o motivo. Nunca invente um link.';
  if (etapa === 'upload') return 'Envie o vídeo (entradas.video_url) ao canal do YouTube do cliente como NÃO LISTADO, com o título, a descrição e as tags de entradas, e aplique a thumbnail (entradas.thumbnail_url).' +
    (perfil.nicho === 'infantil' ? ' Marque como conteúdo para crianças.' : '') + ' Marque que o vídeo usa conteúdo gerado por IA. Não publique: o cliente aprova antes.' + pub;
  if (etapa === 'agendamento') return 'O cliente aprovou. Agende o vídeo do YouTube (entradas.youtube_url) para ' + (video.publicar_em ? 'a data e hora de entradas.publicar_em (horário de Brasília)' : 'publicar agora') + '. Entregue o link do vídeo.' + pub;
  if (etapa === 'postagem') return 'Confira no YouTube se o vídeo (entradas.youtube_url) já está PÚBLICO. Só entregue quando estiver público de verdade; se ainda estiver agendado, chame abacaxy_etapa_falhou dizendo o horário agendado.' + pub;
  if (etapa === 'reels') return 'Poste este Short como Reels no Instagram do cliente (arquivo em entradas.video_url, legenda em entradas.legenda).' + pub;
  return '';
}

module.exports = { NICHOS, PUBLICOS, VOZES, ESTILOS, FORMATOS, blocosDoLongo, P, instrucaoAgente };
