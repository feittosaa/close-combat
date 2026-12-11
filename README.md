# Close Combat

Jogo de luta 2D para Linux e Windows, com arte ilustrada original, simulação determinística e foco em leitura de ações, distância, pressão e defesa.

**[Baixar Close Combat 0.1.0 Beta](https://github.com/feittosaa/close-combat/releases/tag/0.1.0)** · [Instalação](#instalação) · [O que jogar](#estado-atual)

[![Momentos de luta de Close Combat em diferentes cenários: clique para ver o vídeo](https://pub-4def06b277c5467788b311eb6a6f892e.r2.dev/media/8c27e026f311c14641f3eb4a9c3cc9fe25417738424e9b2524afc2a3ea8b1bae)](https://pub-4def06b277c5467788b311eb6a6f892e.r2.dev/media/40edccfaf9e1de87987ad657641e1fdb5c91df5404096998d4d4db855d2f080a)

*Texas em ação: um combo quebrado por combo breaker, um combo completo, a ultimate dela na Praia e a ultimate do SM0G-000 contra ela. Clique na imagem para ver o vídeo.*

## Instalação

Abra [a página da versão 0.1.0 Beta](https://github.com/feittosaa/close-combat/releases/tag/0.1.0) e escolha o instalador do seu sistema na seção **Assets**. Os pacotes são para computadores de 64 bits com processador Intel ou AMD.

| Sistema | Arquivo |
| --- | --- |
| Linux | `Close-Combat-0.1.0-linux-x86_64.AppImage` |
| Windows | `Close-Combat-0.1.0-windows-x64.exe` |

### Linux

1. Baixe o AppImage.
2. Nas propriedades do arquivo, marque **Permitir executar como programa**. Se preferir usar o terminal, abra-o na pasta do download e rode o comando abaixo.

   ```sh
   chmod +x Close-Combat-0.1.0-linux-x86_64.AppImage
   ```

3. Abra o arquivo pelo gerenciador de arquivos ou execute-o pelo terminal.

   ```sh
   ./Close-Combat-0.1.0-linux-x86_64.AppImage
   ```

### Windows

1. Baixe e abra o instalador `.exe`.
2. Siga as etapas da instalação e abra **Close Combat** pelo menu Iniciar ou pelo atalho.
3. Se o SmartScreen exibir um aviso sobre o instalador beta, confira se o arquivo veio da página oficial da versão. Depois selecione **Mais informações** e **Executar assim mesmo**.

### Primeira vez no jogo

Mantenha a conexão com a internet durante a primeira abertura. O jogo baixa e verifica os arquivos de arte e áudio. Quando o menu abrir, escolha **Tutorial** para aprender os controles ou **Treino** para experimentar os personagens.

## Proposta

Close Combat quer ser um jogo de luta de ritmo rápido em que cada ação é legível: antecipação, contato e recuperação aparecem com clareza, e o jogador sempre sabe por que ganhou ou perdeu uma troca. A intenção de ritmo vem dos anime fighters, e a linguagem visual, de ilustração 2D com contorno expressivo, cores chapadas e sombras recortadas, inspirada em jogos como Hades e na animação tradicional desenhada à mão. São referências de intenção; os desenhos, as regras e os personagens são originais.

Princípios do projeto:

- **Legibilidade antes de tudo.** Sem bastidores escondidos: o motor decide as regras, e a apresentação nunca altera o gameplay.
- **Cada personagem é um estilo de jogo.** Cada kit tem dados, golpes e combos próprios, escritos à mão, e não derivam de um arquétipo genérico.
- **Treino de verdade.** Modo treino, tutorial com exemplos e combos avançados testados na própria simulação.
- **Jogo para todos.** Oito idiomas, controles remapeáveis e suporte a controle (gamepad).

## Estado atual

### Já implementado

- **Modos:** Arcade, Treino, Tutorial e PvP local.
- **Tutorial completo:** movimento, golpes básicos, combos, combos avançados e uma seção de rage (reforço de especial, Rage Rush e combo breaker).
- **Sistemas de combate:** quique na parede, combo breaker, Rage Rush e ultimates.
- **Personagens (3), em 3 arquétipos iniciais:** Bob (Shoto), Texas (Zoner) e SM0G-000 (Grappler).
- **Cenários (3 iniciais, 6 contando variações e treino):** Fazenda, Saloon (Dia, Noite e Retrô), Praia e a Sala de treino.
- **Idiomas (8):** português, inglês, espanhol, italiano, alemão, japonês, coreano e mandarim.
- **Controles:** teclado remapeável para os dois jogadores e suporte a controles de jogo.

### Em planejamento

- **Modo roguelike,** que será o modo principal do jogo.
- **Mais conteúdo:** 6 novos cenários, com interações próprias e propriedades únicas.
- **6 novos personagens,** cobrindo os principais arquétipos dos jogos de luta: Puppet, Gimmick, Rushdown, Stance, Mixup e Setplay.
- **Combate e flow melhorados** e um sistema de Rush aprimorado.
- **Áudio:** voz de narrador e músicas para os cenários.
- **Progressão:** sistema de maestria e rank por personagem.
- **Online:** modo online e matchmaking.
- E o que mais surgir pelo caminho.

Os números, as listas de tarefas e a situação detalhada de cada peça ficam na [pipeline](pipeline.md); este resumo é só uma visão geral.

## Executar em desenvolvimento

Usar Node.js 22 e npm.

```sh
npm ci
npm run assets:pull
npm run dev
```

Imagens, áudios, fontes tipográficas e vídeos ficam no Cloudflare R2. O arquivo `assets.lock.json` registra o hash de cada mídia, e `npm run assets:pull` baixa o que falta ou mudou. Rode-o de novo depois de um `git pull` que altere o lock. Quem altera mídias envia com `npm run assets:push`, que exige o `rclone` configurado com acesso ao bucket, e commita o lock atualizado.

## Validar

```sh
npm test -- --run
npm run build
git diff --check
```

As rotas de exemplo e os combos avançados do tutorial vêm de `npm run combos:find`, que testa entradas legais na simulação e grava `src/training/comboRoutes.json`; refazer após mudar golpes ou receitas (os testes acusam rotas desatualizadas).

Para conferir a versão compilada, executar `npm run preview`. Mudanças visuais e de controles também precisam de revisão no navegador; testes e build não comprovam qualidade visual.

## Organização

`src/engine/` contém simulação, dados, colisão e combate; `src/input/` adapta entradas; `src/rendering/` apresenta o estado; `src/scenes/` organiza o fluxo; `src/ui/` e `src/training/` oferecem interface e ferramentas. Assets ativos ficam em `src/assets/`; referências canônicas e metadados de arte em `assets/art/`. Testes ficam em `src/tests/`.

O motor decide as regras; a apresentação não altera gameplay. Controles são remapeáveis. Dados e manifestos descrevem cada conteúdo, e seus detalhes de design pertencem exclusivamente à pipeline.

## Documentos

- [Base](base.md): princípios e decisões gerais.
- [Identidade visual](identidade-visual.md): linguagem artística e critérios de produção.
- [Pipeline](pipeline.md): conteúdo específico, estado do trabalho, tarefas e validações.
