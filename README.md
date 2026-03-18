# 🎸 Guitar Study Pro

Aplicação web para estudo de guitarra com separação de stems powered by AI.

## ✨ Funcionalidades

- 🎵 **Player de Áudio** - Carregue músicas e controle playback (velocidade, pitch, loop)
- 🎸 **Separação de Stems** - Separe músicas em: Vocals, Guitar, Bass, Drums, Piano, Other
- 📝 **Tablatura Sincronizada** - Cole tablaturas e acompanhe com highlight automático
- 💾 **Persistência de Sessão** - Suas músicas e configurações são salvas automaticamente
- 🎯 **Metrônomo** - Com tap tempo e ajustes de BPM
- 🌙 **Tema Escuro** - Interface otimizada para estudo

## 🚀 Tecnologias

- **Frontend**: HTML5, CSS3, TailwindCSS, Web Audio API
- **Backend**: Node.js, Express
- **Separação de Áudio**: MVSEP API (BS Roformer)
- **Persistência**: IndexedDB

## 📦 Instalação

```bash
# Clone o repositório
git clone https://github.com/guinness77/guitar-study-pro.git
cd guitar-study-pro

# Instale dependências
npm install

# Inicie o servidor
npm start
```

Acesse em: http://localhost:3002

## 🔧 Configuração

O arquivo `server.js` usa a API do MVSEP para separação de stems.

## 📋 Formato da Tablatura

```
### Riff A - Intro
**Tempo**: 0:00 - 0:32
PM|--------------------------------|
Bb|0-0-0-0-0-0-0-0|0-0-0-0-0-0-0-0|

### Riff B - Verso
**Tempo**: 0:32 - 1:15
Bb|5-7-8-7-5-3-5|
```

## 📄 Licença

MIT
