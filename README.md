<div align="center">

# 🐉 MyTable

### Sua mesa de RPG, organizada em um só lugar

![Version](https://img.shields.io/badge/versão-0.5-8a5cf6?style=for-the-badge)
![Made with AI](https://img.shields.io/badge/feito%20por-IA%20%F0%9F%A4%96-blueviolet?style=for-the-badge)
![Local First](https://img.shields.io/badge/100%25-local-2ea043?style=for-the-badge)
![License](https://img.shields.io/badge/uso-pessoal-lightgrey?style=for-the-badge)

![React](https://img.shields.io/badge/React_18-149eca?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_5-646CFF?style=flat-square&logo=vite&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-433e38?style=flat-square)
![No Backend](https://img.shields.io/badge/backend-nenhum-orange?style=flat-square)

</div>

<br>

> [!IMPORTANT]
> **Esta aplicação foi criada inteiramente por Inteligência Artificial** — código, design e esta própria documentação — a partir de pedidos em linguagem natural, sem nenhuma linha escrita manualmente por um humano. É um projeto pessoal, sem garantias: use por sua conta e risco. 🤖

<br>

Mapa interativo, fichas de personagens, NPCs, locais, combates e anotações de sessão — tudo no navegador, sem servidor, sem conta, sem depender de internet.

<br>

## 📑 Índice

- [✨ O que é / para que serve](#-o-que-é--para-que-serve)
- [⚙️ Como funciona por baixo dos panos](#️-como-funciona-por-baixo-dos-panos)
- [📋 Pré-requisitos](#-pré-requisitos)
- [🚀 Como rodar localmente](#-como-rodar-localmente)
- [🎲 Primeiro uso](#-primeiro-uso)
- [💾 Backup e reset de dados](#-backup-e-reset-de-dados)
- [🛠️ Stack técnica](#️-stack-técnica)

<br>

## ✨ O que é / para que serve

MyTable é um **hub para quem narra (ou joga) uma campanha de RPG de mesa**. Em vez de espalhar anotações entre cadernos, PDFs e planilhas, você organiza tudo por **mundo/campanha** dentro do app — e pode manter vários mundos salvos ao mesmo tempo, alternando entre eles quando quiser.

| Ícone | Aba | O que você encontra |
|:---:|---|---|
| 🗺️ | **Mapa** | Imagem do mundo com zoom/pan e marcadores clicáveis para cada local |
| 🧙 | **Personagens (PJs)** | Ficha resumida: atributos, HP, CA, perícias, traços e retrato |
| 👤 | **NPCs** | Papel, personalidade, aparência, tags e vínculo com um local — com filtros e busca |
| 📍 | **Locais** | Organizados por região, com descrição e pontos de interesse |
| ⚔️ | **Encontros** | Tracker de combate: iniciativa, HP, condições e turno atual |
| 📝 | **Notas** | Anotações de sessão por categoria, com fixação, vínculos e anexos |
| 🔮 | **Lore** | Imortais/deuses, arcos de campanha e itens mágicos |

> [!NOTE]
> Não há login, conta ou nuvem: é uma aplicação **100% local**, pensada para rodar na sua própria máquina enquanto você prepara ou conduz a sessão.

<br>

## ⚙️ Como funciona por baixo dos panos

<table>
<tr>
<td width="50%" valign="top">

### 🔌 Sem backend

Tudo roda **dentro do seu navegador**. Depois de instalado, não precisa de internet para usar.

</td>
<td width="50%" valign="top">

### 🔒 Seus dados, sua máquina

Nada é enviado para nenhum servidor. Você escolhe onde seus mundos ficam salvos.

</td>
</tr>
</table>

Os dados podem ser guardados de duas formas:

<details open>
<summary><b>📁 1. Pasta local no disco</b> — recomendado, Chrome/Edge</summary>
<br>

Você autoriza o app a usar uma pasta (`storage/`, na raiz do projeto) e cada mundo é salvo como **arquivos JSON de verdade** nela — dá pra abrir, copiar ou fazer backup manualmente. A permissão é pedida só **uma vez**; depois disso o navegador lembra sozinho.

</details>

<details>
<summary><b>🌐 2. Armazenamento do navegador</b> — fallback automático</summary>
<br>

Usado automaticamente em navegadores sem suporte à API de pastas (Firefox, Safari) ou se você optar por "continuar sem pasta". Os dados ficam salvos no `localStorage` do próprio navegador.

</details>

<br>

Imagens (mapas e retratos) e anexos de notas são guardados junto com o mundo correspondente, e você pode **exportar/importar mundos** (como pasta ou `.zip`) para levar sua campanha para outro computador.

<br>

## 📋 Pré-requisitos

- 🟢 **[Node.js](https://nodejs.org/)** versão 18 ou superior (já inclui o `npm`)
- 🌍 Um navegador **Chromium** (Chrome ou Edge) é recomendado, para poder usar a pasta local de dados — Firefox/Safari funcionam normalmente, mas usam apenas o `localStorage`

<br>

## 🚀 Como rodar localmente

```bash
# 1. clone o repositório e entre na pasta
git clone <url-do-repositório>
cd mytable

# 2. instale as dependências
npm install

# 3. suba o servidor de desenvolvimento
npm run dev
```

Abra **http://localhost:5173** no navegador e pronto! 🎉

> [!TIP]
> Enquanto o `npm run dev` estiver rodando, qualquer alteração de código recarrega a página sozinha (hot-reload) — não precisa reiniciar. Para parar, `Ctrl+C` no terminal.

<details>
<summary>📦 Build de produção (opcional)</summary>
<br>

Se quiser gerar uma versão otimizada e estática (por exemplo, para hospedar em algum lugar):

```bash
npm run build    # gera a pasta dist/
npm run preview  # serve a build localmente para conferir
```

</details>

<br>

## 🎲 Primeiro uso

1. **📁 Conecte uma pasta de dados** — na primeira abertura, o app pede para conectar a pasta `storage/` do projeto, garantindo que seus mundos fiquem salvos como arquivos reais no disco. Prefere não conceder a permissão? Escolha **"continuar sem pasta"** e os dados vão para o navegador.
2. **🌍 Crie um mundo** — nome da campanha, sistema de RPG e, opcionalmente, uma imagem de mapa.
3. **🧭 Navegue pelo menu lateral** — Mapa, Personagens, NPCs, Locais, Encontros, Notas e Lore — e comece a cadastrar sua campanha.

<br>

## 💾 Backup e reset de dados

<details>
<summary><b>📁 Com pasta conectada</b></summary>
<br>

Seus mundos estão em `storage/worlds/<id>/` dentro do projeto — copiar essa pasta **é** o backup. Para apagar tudo, esvazie a pasta `storage/` e recarregue a página.

</details>

<details>
<summary><b>🌐 Sem pasta (modo navegador)</b></summary>
<br>

Abra o console do navegador (`F12`) na aba do app e rode:

```js
localStorage.removeItem('mytable-meta');
Object.keys(localStorage).filter(k => k.startsWith('mytable-world-')).forEach(k => localStorage.removeItem(k));
location.reload();
```

</details>

<details>
<summary><b>🔁 Esquecer a pasta conectada</b></summary>
<br>

Para o navegador "esquecer" a pasta e voltar a perguntar no próximo carregamento, apague o IndexedDB `mytable-fs` pelas DevTools (aba **Application → IndexedDB**).

</details>

<br>

## 🛠️ Stack técnica

<div align="center">

| Camada | Tecnologia |
|---|---|
| ⚛️ Framework | React 18 |
| ⚡ Build | Vite 5 |
| 🐻 Estado | Zustand, com persistência customizada (pasta local ou `localStorage`) |
| 🎨 Estilo | CSS puro — sem framework |

</div>

Detalhes de arquitetura para quem for mexer no código estão em **[CLAUDE.md](CLAUDE.md)**.

<br>

<div align="center">

Feito com 🤖 + 🎲

</div>
