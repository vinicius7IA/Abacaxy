# Brand Book — Empresa de YouTube | Abacaxy

> Manual oficial de identidade e regras de produção dos 4 canais do Vinícius, guardado dentro do Abacaxy. Qualquer agente (ou o Vinícius) consulta aqui antes de produzir: logo, banner, marca-d'água, cores, fontes, thumbnail, vídeo, descrição e frequência — sem adivinhar nada.
>
> **Versão 1.0 — 06/12/2026.** Versão navegável com imagens: `brand-book.html` (mesmo conteúdo). Quando uma regra mudar, atualize os dois arquivos juntos — o brand book é a fonte única de verdade da identidade dos canais.

---

## 0. Abacaxy — a marca-mãe

O Abacaxy é o sistema operacional do gestor de tráfego — e a central onde vivem os 4 canais. Tagline oficial: **“Menos cliques. Mais campanhas.”**

- **Mascote Caxy — com Y** (não “Baxi”): abacaxi 3D, moletom preto, headset, óculos escuros verdes com `</>`. Arquivo: `~/workspace/caxy-app/caxy.png`
- **Fundo preferido:** escuro (dark). Nunca usar a identidade do Dobra (branco/vermelho) dentro do Abacaxy.

### Cores

| Uso | Cor | Hex |
|---|---|---|
| Verde principal | Verde-limão | `#A3E635` |
| Amarelo destaque | Amarelo | `#FFD23F` |
| Fundo | Preto | `#0B0F14` |
| Superfícies / cards | Cinza escuro | `#161B22` |
| Texto / fundo claro | Branco | `#FFFFFF` |
| Secundária | Roxo | `#7C3AED` |

### Fontes

- **Logo:** Satoshi Bold · **Títulos:** General Sans Semibold · **Corpo:** Inter Regular
- Satoshi e General Sans não existem no Google Fonts — na web usa-se **Inter + fallbacks do sistema**. Nunca instalar fontes em `/usr/share` (o servidor apaga no restart); os arquivos ficam em `~/workspace/`.

### App

- Repo: `vinicius7IA/Abacaxy` (branch `main`) · Deploy Vercel: `abacaxy.vercel.app`
- Páginas: `index.html` (dashboard-ferramenta) · `vendas.html` (página de vendas do kit Caxy) · `brand-book.html` (este manual)
- Dashboard é uma **ferramenta de verdade** (gráficos, sidebar, módulos separados) — nunca só cartões jogados. Dados sempre reais: nunca inventar números; gráficos mostram os snapshots reais + linhas de meta, com nota explícita quando há poucos pontos.

---

## 1. Dobra da Página — no ar ✅

- **Canal:** Dobra da Página — `youtube.com/@dobradapagina` · ID `UCVA5co41Xbw7DAgxWFmGu4w` · conta `euviniciusdotrafego@gmail.com`
- **Instagram:** `@dobradapaginaoficial`
- **Descrição:** “Um livro por dia, resumido em conversa. Todo dia às 9h, um livro de negócios e gestão resumido em uma conversa pra você ouvir no carro.”
- **Meta:** monetizar — **1.000 inscritos + 4.000 horas** (07/12/2026: 7 inscritos, 52 views, 2,7h — Studio)

### Logo

- **Logo oficial:** D preto + barras de onda vermelhas + triângulo vermelho. Arquivo: `~/workspace/imagine_media/dobra-da-pagina-logo-1080.png` (1080×1080). Foto de perfil = **ícone só**, sem texto.
- **Marca-d'água:** `~/workspace/marcas-dagua/dobra-150.png` (150×150) — símbolo D do logo. **Já aplicada no Studio**, exibição “o vídeo inteiro”.
- **Banner:** `~/workspace/imagine_media/dobra-da-pagina-banner-youtube-2560x1440.png` (2560×1440) — “VÍDEO TODO DIA”. O banner usa o nome completo do canal; só a foto de perfil usa o ícone sozinho.

### Cores

| Uso | Cor | Hex |
|---|---|---|
| Fundo | Branco | `#FFFFFF` |
| Texto / D do logo | Preto | `#000000` |
| Destaque / onda / barra | Vermelho | `#E93F40` |
| Título do livro na thumb | Cinza | `#737373` |

### Fontes

**Montserrat ExtraBold** para títulos; Montserrat para o resto. Padrão em TUDO (thumbs, capas, banners, textos de vídeo, carrosséis, PDFs). Arquivos em `~/workspace/fonts/montserrat/`.

### Thumbnail — modelo v3/v4 aprovado (1280×720)

- Fundo branco; **3 linhas Montserrat ExtraBold 118px**, topos da tinta em **y=180 / 310 / 445**.
- Linha do meio sobre **retângulo vermelho #E93F40** medido pela tinta real (textbbox): padding 24px vertical / 34px horizontal, raio 14% da altura. É um **retângulo de cantos levemente arredondados — NÃO uma pílula/cápsula**.
- Linhas de cima e de baixo JUNTAS da barra vermelha, com respiro pequeno (~22–27px), sem grudar.
- **Título do livro embaixo em CINZA #737373**, Montserrat ExtraBold 40px, alinhado à esquerda no x do bloco de texto, topo da tinta y=580. Nunca preto e grande.
- Capa do livro: **edição BRASILEIRA, 3D** (render do livro físico), original, em português, 420px de largura, inclinada ±5°.
- **v4:** lockup menor (ícone 40px, Bold 22px) + **“VÍDEO TODO DIA” em vermelho**.
- Template **A**: capa inclinada à direita, “RESUMO / EM 30 / MINUTOS” + [TÍTULO DO LIVRO]. Template **B**: capa inclinada à esquerda, “ENTENDA / O LIVRO / INTEIRO” + [TÍTULO DO LIVRO] · 30 min.

### Vídeo — modelo aprovado

- **30 minutos, denso e profundo.** Conversa entre dois apresentadores: **Rafael = avocado_v2:MAI_03** (masculino) e **Carol = avocado_v2:MAI_01** (feminino). Nunca inverter as vozes.
- 1920×1080, **30 fps**. Tudo **centralizado** no quadro. Longo 1920×1080; Shorts 1080×1920.
- Hosts em **fotos circulares** (borda vermelha fina, estática, sem anel pulsante), Carol à esquerda, Rafael à direita, menores no quadro; **onda sonora animada no centro**; nomes embaixo; watermark **“© Dobra da Página”** no topo direito.
- **SEM legenda queimada** (a legenda automática do YouTube basta). SEM ícone D no topo. SEM texto “DOBRA DA PÁGINA” embaixo.
- **Ep1 é a exceção:** vídeo estático da thumbnail, já publicado — não mexer.
- **Onda vermelha — atenção:** `showwaves colors=0xE93F40` NÃO produz vermelho. Usar onda branca + `colorchannelmixer=0.9137:0:0:0:0.2471:0:0:0:0.2510:0:0:0` + `format=rgb24` + `colorkey=black`. Verificar por **leitura de pixels** (vermelho presente, 0 px verde-azulados), em vários momentos do vídeo.
- **Motion:** expressões de tempo do ffmpeg (`drawtext/drawbox` com `t`) NÃO animam sobre entrada lavfi `color` — motion se faz com frames PIL + ffmpeg. `zoompan` congela o vídeo — não usar.
- Final de cada vídeo: **referência cruzada** a outro vídeo do canal + end screen. O trailer NÃO anuncia o próximo livro.

### Shorts / Reels — motion (40–60s, com voz)

- **MOTION DESIGN** (tipografia cinética, ícones, gráficos/charts animados) — NÃO edição normal com clipes, NÃO pessoas reais, NÃO fotos/vídeos de pessoas.
- **Todos com VOZ** (Rafael/Carol alternando) e **mínimo 40 segundos (40–60s)**. Nunca agendar Short sem voz ou com menos de 40s. **Regra absoluta: não pode ter vídeo sem áudio.**
- **Nunca repetir o mesmo roteiro** — cada Short tem roteiro/ângulo único; hook nos primeiros segundos.
- Os mesmos 3 vídeos vão para YouTube Shorts e Instagram Reels, agendados em horários espaçados (11h / 15h / 19h).

### Descrição, links e monetização

- Descrição **organizada com seções**; link de afiliado **Shopee** do livro do dia — sempre o anúncio de **MAIOR comissão**, exemplar **novo e lacrado**; descartar usados e PDFs mesmo com % maior. **Nunca inventar link.**
- Apresentadores citam o link de compra do livro físico **pelo menos 3 vezes** (começo, meio e fim) — vale a partir do ep3; ep2 isento.
- **Comentário fixado** em todo vídeo com o link: “Quer comprar o livro? Compre com o nosso link e ajude a apoiar o nosso canal”.
- Instagram do dia: 1 **card motivacional** (alterna fundo branco/preto, minimalista, Montserrat, SEM link, SEM nome do canal, SEM logo) + 1 story/dia.
- **NUNCA marcar conteúdo como gerado por IA** no YouTube. Após cada upload, abrir a página pública e, se o selo de IA aparecer, remover no Studio na hora.
- Nunca ler o livro em voz alta (direitos autorais). Capa sempre BR 3D (buscar no Google/navegador quando precisar — autorizado).

### Frequência

**1 vídeo longo/dia às 9h** + 3 Shorts + 3 Reels + 1 card + 1 story, todos os dias. Tudo agendado dentro das plataformas. **Prioridade: YouTube sempre antes do Instagram.** Uploads usam a versão `-upload.mp4` (CRF 33, ~60–80 MB, 1920×1080).

---

## 2. Explicando Finanças — canal ainda não criado (aguardando verificação de identidade)

- **Canal:** Explicando Finanças — nome-alvo, só confirma na criação no Studio (busca não achou canal com esse nome exato). Conta `euviniciusdotrafego@gmail.com`.
- **Tema:** Finanças, negócios, dinheiro e investimento — explicado com desenho. Cartoon 2D, em português.
- **Referência:** canal Manual da Evolução, vídeo “O Que É Educação Financeira? Como Usar o Dinheiro?” (340 mil views).
- **Nomes descartados:** “Desmistificando Negócios” (cancelado pelo Vinícius), “Manual dos Negócios” (já existe), “Explicando Negócios” (já existe — Téo Barros).

### Logo — NOVA (06/12/2026 13:19)

- **Logo oficial:** monograma dourado “EF” com seta subindo, fundo preto, borda dourada arredondada. Arquivo: `~/workspace/explicando-financas/identidade/logo-1080.png` (1254×1254).
- **Descartada:** árvore de dinheiro — guardada em `logo-1080-arvore.png`.
- Regra: nunca esticar, nunca trocar as cores, nunca colocar texto dentro do ícone.
- **Marca-d'água:** `~/workspace/marcas-dagua/explicando-financas-150.png` (150×150) — logo oficial diminuída.
- **Banner:** `~/workspace/explicando-financas/identidade/banner-2560x1440.png` (2560×1440), faixa preta+amarelo. **Direção mudada 06/12 13:24 (Vinícius):** ele gostou da versão da **PLANTA (árvore de dinheiro)** — quer ela em **3D**, com o nome do canal grande e **MAIS COLORIDA** (o dourado ficou dourado demais). A v2 com a planta em 3D está sendo feita. Versão anterior guardada em `banner-2560x1440-v1.png`.

### Cores

| Uso | Cor | Hex |
|---|---|---|
| Faixa da thumb / banner | Preto | `#000000` |
| Texto da faixa / destaque | Amarelo | `#FFD400` |
| Fundo | Branco | `#FFFFFF` |
| Personagem “COM” / dinheiro | Verde | `#22A447` |
| Vaso da árvore / regador | Azul | `#2E86DE` |
| Personagem “SEM” / $$ | Vermelho | `#E93F40` |
| Texto secundário | Cinza | `#737373` |

### Fontes

**Montserrat ExtraBold** (títulos de thumb/banner, caixa alta, amarelo sobre preto; rótulos SEM/COM, preto sobre branco). Textos corridos/taglines: Montserrat SemiBold.

### Estilo visual

- **Cartoon 2D ilustrado** — personagens de traço preto grosso, cores chapadas. **NÃO 3D, NÃO mapa mental no papel.**
- Mascote Papelzinho 3D foi **REJEITADO** pelo Vinícius (“Não gostei”) — não insistir. Mascote em aberto; o símbolo é a árvore de dinheiro (lado COM) — a logo nova é o monograma EF.

### Thumbnail — template v1 (1280×720)

- **Faixa preta no topo:** y=0..150, largura total. **Título da faixa:** Montserrat ExtraBold, amarelo #FFD400, caixa alta, 96px inicial com auto-ajuste para caber em 1220px, centralizado na faixa.
- **Divisão:** fundo branco; divisor vertical preto de 8px em x=636..644, de y=150 até y=720.
- **Esquerdo (SEM):** rótulo “SEM X” ExtraBold 58px preto, centrado em x=320, y=175. Personagem estressado de camisa vermelha segurando papel com $$. Rótulo inferior “SEM EDUCAÇÃO / FINANCEIRA” Bold 34px, x=320, y=640 e y=678.
- **Direito (COM):** rótulo “COM X” ExtraBold 58px preto, centrado em x=960, y=175. Personagem feliz de camisa verde + árvore de dinheiro em vaso azul. Rótulo inferior “COM EDUCAÇÃO / FINANCEIRA” Bold 34px, x=960, y=640 e y=678.
- Personagens fixos: estressado de vermelho = SEM; barbudo feliz de verde = COM. Medir a tinta real com textbbox, nunca a caixa da fonte. Rebuild: `build_assets.py` na pasta de identidade.

### Vídeo

- Ep1: “Como o dinheiro funciona” (SEM vs COM educação financeira), narração Rafael, 1920×1080 30fps.
- **Movimento de verdade em todas as cenas** — câmera em movimento, elementos animados, transições. A primeira versão (só imagem parada + narração) foi **rejeitada pelo Vinícius** (“vídeo precisa ser bem feito”). Técnica: frames PIL + ffmpeg (não `drawtext/drawbox` com `t` em lavfi, não `zoompan`).
- Verificar movimento comparando frames dentro da mesma cena + volumedetect no áudio.
- Todos os vídeos com narração/áudio — nada mudo. Nunca marcar como gerado por IA.

### Descrição e links

Links/afiliados: **a definir com o Vinícius** — não inventar links. Títulos sempre chamativos, mas o vídeo precisa entregar a verdade do título.

### Frequência

**Vídeo todo dia** (decisão do Vinícius, 06/12/2026: todos os canais postam todo dia). Cronograma detalhado a definir após a criação do canal.

---

## 3. GOAT Momentos GTA 6 — canal ainda não criado (aguardando verificação de identidade)

- **Canal:** GOAT Momentos GTA 6 (“algo assim” — handle só confirma na criação no Studio; busca não achou canal com esse nome exato). Conta `euviniciusdotrafego@gmail.com`.
- **Conceito:** só os MELHORES momentos e descobertas das lives de GTA 6. “Saiu no GOAT Moments” é o selo — o sonho dos streamers é aparecer nos cortes. Curadoria pesada.
- **Jogo:** Grand Theft Auto VI — **lançou 19/11/2026** (PS5/Xbox, R$ 449,90, Metacritic 99, pico de 7,9 mi de espectadores simultâneos). Os cortes são de lives reais, não de notícia/teoria.

### Logo — FINAL (criada pelo Vinícius, 06/12/2026 13:08)

- **Logo oficial:** bode com coroa dourada e óculos escuros refletindo Vice City, texto grafite “GOAT MOMENTS”, “grand theft auto VI” + controle, skyline rosa/roxo. Arquivo: `~/workspace/gta6-cortes/identidade/logo-1080.png` (1284×723, retangular — para foto de perfil será necessária uma versão quadrada na criação do canal).
- **Descartadas:** `logo-1080-v1.png`, `logo-1080-cartoon.png`, `logo-1080-neon.png` (tesoura).
- **Marca-d'água:** `~/workspace/marcas-dagua/goat-gta6-150.png` (150×150, fundo transparente) — logo oficial diminuída, centralizada.
- **Banner:** `~/workspace/gta6-cortes/identidade/banner-2560x1440.png` (2560×1440). **Em refação (v2):** fundo da logo removido de verdade (a v1 tinha uma sombra/retângulo atrás do emblema) + tagline “VÍDEO TODO DIA”. Versão anterior guardada em `banner-2560x1440-v1.png`.

### Cores

| Uso | Cor | Hex |
|---|---|---|
| Rosa choque | Rosa | `#FF2E88` |
| Ciano neon | Ciano | `#00E5FF` |
| Roxo | Roxo | `#7B2FFF` |
| Fundo | Preto | `#0A0A0A` |
| Destaque | Amarelo | `#FFD400` |

**Fundo escuro** (diferente do Dobra, que é branco — gamer pede escuro). **Nunca copiar:** logo oficial do GTA VI, capa oficial, artes dos trailers, rosto da Lucia/Jason. Tudo arte original.

### Fontes

**Montserrat ExtraBold**, caixa alta (mesma família dos outros canais).

### Thumbnail (longos, 1280×720)

- Reação do streamer à esquerda, momento do jogo à direita.
- Texto grande de 3 a 5 palavras em **amarelo/rosa com contorno preto**; selo “GTA 6” no canto.

### Vídeo — formato (Vinícius, 06/12/2026 13:11)

- **Longos horizontais de 10–15 min** com os MELHORES MOMENTOS — ex.: as melhores reações dos streamers ao descobrir algo no jogo. 1920×1080, **legendado**, narração ligando os cortes, organizado. Nunca só juntar cutscenes.
- **Shorts/Reels 30–60s:** os melhores momentos, **caçando o que está em alta** no momento. Hook nos 2 primeiros segundos (a frase/momento mais engraçado). Layout Gameplay/React (facecam em cima, jogo embaixo). **Legenda palavra por palavra.**
- Todos os vídeos com áudio — nada mudo. Nunca marcar como gerado por IA.

### Cortes — regras de uso (importante)

- **SEM autorização prévia** (Vinícius, 06/12/2026 13:11): os streamers GOSTAM que façam cortes deles — cortar direto, sem pedir permissão antes.
- **Crédito SEMPRE:** nome + @ do streamer na descrição e no comentário fixado, link da live/VOD original; tarja com o @ do streamer nos 3 primeiros segundos.
- **Transformar sempre:** narração/comentário por cima, zoom/recorte da facecam, legenda palavra por palavra, título e contexto próprios, ritmo (tirar silêncios). Reupload puro = conteúdo reutilizado (sem monetização) + risco de strike.
- **NUNCA postar:** final do jogo, cutscenes isoladas ou compilação de cutscenes, vazamentos/pré-lançamento, nudez, vídeos ensinando trapaça/glitch/mods, venda de contas, programas de TV/comédia de dentro do jogo sozinhos.
- **Música do rádio do jogo:** pertence às gravadoras — gera Content ID. Remover na edição (ou “Mute Licensed Music” antes de gravar).
- Política Rockstar/Take-Two: tolerância, não licença — a Take-Two pode remover qualquer conteúdo a qualquer momento. Vídeo patrocinado/publi com imagens do jogo precisa de permissão.
- Checklist antes de postar: fonte ok? crédito + link? transformado? sem final/cutscene/vazamento? música licenciada removida? spoiler avisado no título se for momento de história?

### Frequência

**Vídeo todo dia** (longos 10–15 min + Shorts). Na largada: 3 Shorts/dia (11h/15h/19h). Primeiro lote: **9 Shorts prontos antes de lançar** (3 dias de reserva). Instagram do canal: mesmos Shorts como Reels + 1 story/dia (Vinícius vai providenciar o Instagram).

---

## 4. Durma com a Bíblia (Kids) — canal ainda não criado (aguardando verificação de identidade)

- **Canal:** Durma com a Bíblia (Kids) — com o “(Kids)” no final, exatamente assim em tudo. Handle só confirma na criação no Studio. Conta `euviniciusdotrafego@gmail.com`.
- **Conceito:** **Canal DARK** de histórias bíblicas para dormir — sem apresentador, sem rosto, sem o Vinícius aparecer. O canal roda sozinho. A pessoa PROCURA o vídeo (“história de Jesus pra dormir”) e ouve até dormir. Público: crianças de 3 a 8 anos, assistido na hora de dormir, em família.
- **Nomes preteridos:** “Durma com Jesus” (conflito com “Durma com Jesus essa Noite”, 27,5 mil inscritos), “Pequenos da Fé” (conflito), “Turminha da Arca” (conflito), “Soninho Bíblico”, “Momentos com a Bíblia” (oferecido como alternativa — ele manteve Durma com a Bíblia).

### Logo — FINAL (criada pelo Vinícius, 06/12/2026 13:09)

- **Logo oficial:** Jesus, Moisés, Davizinho com harpa e coroa, Maria e um cordeirinho dormindo, lua e estrelas, placa de madeira “Durma com a Bíblia Kids” + botão do YouTube, Bíblia aberta. Arquivo: `~/workspace/canal-infantil-cristao/identidade/logo-1080.png` (1254×1254).
- **Descartadas:** `logo-1080-antiga.png` (lua + livro) e `logo-1080-v1.png` (personagens abraçados, sem placa).
- **Marca-d'água:** `~/workspace/marcas-dagua/durma-com-a-biblia-kids-150.png` (150×150, fundo transparente) — logo oficial diminuída.
- **Banner:** `~/workspace/canal-infantil-cristao/identidade/banner-2560x1440.png` (2560×1440). **Em refação (v2):** composição profissional + tagline “VÍDEO TODO DIA”. Versão anterior guardada em `banner-2560x1440-v1.png`.

### Cores

| Uso | Cor | Hex |
|---|---|---|
| Céu noturno | Azul-marinho profundo | `#1B2A52` (tom da logo; sem hex fixado oficialmente — usar o tom da logo) |
| Lua / amarelo suave | Amarelo suave | `#FFE9A8` |
| Texto / estrelas | Branco / dourado suave | `#FFFFFF` |

### Fontes

**Montserrat ExtraBold** para títulos (padrão da empresa), letras arredondadas e suaves no material infantil. Título da thumb: grande, amarelo.

### Thumbnail (1280×720)

- **OBRIGATÓRIO: criança/bebê dormindo + o assunto da história** (ex.: a arca). Sem thumb sem criança dormindo.
- Título grande amarelo. Ep1: “A ARCA DE NOÉ” + “HISTÓRIA BÍBLICA PARA DORMIR”.

### Vídeo — formato final (Vinícius, 06/12/2026 12:42–12:43)

- **Mínimo 10 MINUTOS por vídeo.** 1920×1080, 30 fps, 3D cartoon (estilo Pixar, personagens fofos, cores vivas).
- **Uma imagem para cada trecho da fala:** a imagem é exatamente o que a narração diz naquele momento (falou da arca → mostra a arca). Nada de imagem genérica parada no assunto errado.
- Transições suaves e lentas (crossfade ~0,8s), ritmo calmo de história para dormir. Drift lento de câmera (zoom/pan suave) em cada trecho — o vídeo se mexe, sem animação completa.
- **Abertura fixa em todo vídeo:** a narração começa avisando “mais um vídeo de dez minutos, hoje nós vamos conhecer a história de [nome da história]”. Abertura dirigida a pais e mães e às crianças.
- **Estrutura fixa:** abertura (pais + crianças) → história em trechos com imagem certa para cada um → lição (1 frase) → versículo curto → oração curtinha → boa-noite suave → **referência a outro vídeo no final** (próxima história: Davi e Golias).
- **Narração:** voz feminina suave — **Carol (avocado_v2:MAI_01)**, velocidade 90, ritmo calmo, frases curtas, palavras do dia a dia. Sem sustos e sem violência gráfica (Golias cai, sem sangue; o mar se abre, sem medo).
- Fidelidade à Bíblia, linguagem para criança. **Marcar “conteúdo para crianças”** na publicação (YouTube Kids) — sem comentários, sem anúncios personalizados. Nunca marcar como gerado por IA.

### Títulos, descrição e busca (SEO)

- Padrão de título: **“História de [X] para dormir | Durma com a Bíblia (Kids)”** — ex.: “A Arca de Noé — História Bíblica para Dormir | Durma com a Bíblia (Kids)”.
- Descrição com as palavras que os pais procuram: história bíblica para dormir, história de Jesus para dormir, história infantil para dormir.

### Afiliado Shopee (Vinícius, 06/12/2026 13:11)

- **TODO vídeo tem link de afiliado da Shopee.** A narração fala de algum produto em todo vídeo — menção natural, falada para os **PAIS**, perto do final (antes da oração). Ex.: Bíblia infantil ilustrada, pelúcia da arca/cordeiro, luminária, livro de histórias.
- Link real da Shopee (maior comissão, novo/físico, nunca inventar) na **DESCRIÇÃO**. **Sem comentário fixado:** conteúdo infantil tem comentários desativados no YouTube.

### Frequência

**Vídeo todo dia** (decisão do Vinícius, 06/12/2026). O plano original previa 1 história/semana (sábado 9h) — o cronograma diário (ordem das histórias: Noé, Davi e Golias, Daniel, Jonas, José, Moisés, Ester, Jesus) ainda será detalhado.

---

## Regras globais — valem para os 4 canais

- **Nunca vídeo sem áudio.** “Não pode ter vídeo sem áudio, isso é uma regra.” Todo vídeo tem narração/voz; antes de agendar, conferir o áudio com ffprobe/volumedetect.
- **NUNCA marcar conteúdo como gerado por IA** no YouTube. Após cada upload, abrir a página pública e remover o selo se aparecer.
- **Nunca inventar** números, links, handles ou preços. Nome/handle só se confirmam na criação no Studio.
- **Tudo em 1080p, 30 fps, centralizado.** Longos 1920×1080; Shorts/Reels 1080×1920.
- **Fonte padrão da empresa: Montserrat** (ExtraBold para títulos). Arquivos em `~/workspace/fonts/montserrat/`. Nunca instalar fontes em `/usr/share`.
- **Marca-d'água = a logo oficial diminuída para 150×150 — NADA redesenhado, nada fora da identidade visual** (regra do Vinícius, 06/12/2026 13:13). Versões redesenhadas descartadas ficam guardadas como `*-redesenho.png`.
- **Shopee = maior comissão sempre** (produto novo/físico; descartar usados e PDFs). Recebimento/taxas: o Vinícius completa depois, quando houver comissões.
- **Prioridade: YouTube sempre antes do Instagram.** Tudo agendado dentro das plataformas (YouTube Studio; Instagram via CLI `--publish-at` ou conteúdo programado).
- **Canais dark, sem o Vinícius aparecer, que rodam sozinhos** (princípio geral dele, 06/12/2026 12:43) — exceto o conteúdo pessoal dele sobre Muse no `@euviniciusia`, que ele mesmo grava.
- **Vídeo todo dia, em todos os canais** (decisão do Vinícius, 06/12/2026 13:16).
- **Posicionamento do Vinícius** (fora dos canais): “Eu implemento IA que atende, agenda e vende por você — para empresas que não têm tempo a perder.” Pacotes: Essencial R$ 1.997 · Profissional R$ 2.997 (recomendado) · Premium a partir de R$ 4.997.

> ⛔ **Nunca fazer:** vídeo mudo · marcar IA · inventar link/número · reupar corte sem transformar · imagem parada com narração vendida como “vídeo bem feito” · thumbnail com título preto e grande no Dobra · pílula no lugar do retângulo vermelho do Dobra · usar logo descartada (árvore do Finanças, tesoura/cartoon do GOAT, lua+livro do Durma).

---

## Fontes — onde está cada arquivo

| O quê | Onde |
|---|---|
| Regras de todos os canais (memória) | `~/MEMORY.md` |
| Dobra — meta, regras e cronograma de 30 dias | `~/workspace/goals/monetizar-o-canal-dobra-da-p-gina-no-youtube/GOAL.md` · `.../files/quadro-producao-dobra-da-pagina.md` · `.../files/cronograma-30-dias-dobra-da-pagina.md` |
| Dobra — logo e banner | `~/workspace/imagine_media/dobra-da-pagina-logo-1080.png` · `~/workspace/imagine_media/dobra-da-pagina-banner-youtube-2560x1440.png` |
| Finanças — identidade e logo | `~/workspace/explicando-financas/identidade/identidade-visual.md` · `.../logo-1080.png` · `.../banner-2560x1440.png` |
| GOAT — planejamento | `~/workspace/gta6-cortes/planejamento.md` · `~/workspace/gta6-cortes/identidade/` |
| Durma — planejamento | `~/workspace/canal-infantil-cristao/planejamento.md` · `~/workspace/canal-infantil-cristao/identidade/` |
| Marcas-d'água (todas, 150×150) | `~/workspace/marcas-dagua/` |
| Este brand book | Repo `vinicius7IA/Abacaxy`: `brand-book.html` (versão navegável com imagens) · `docs/brand-book.md` (este arquivo) |

*Atualizado em 06/12/2026. Abacaxy 🍍 — Menos cliques. Mais campanhas.*
