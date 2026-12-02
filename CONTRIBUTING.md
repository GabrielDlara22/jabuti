# Como contribuir

Obrigado pelo interesse! 🐢

1. Faça um fork e crie uma branch: `git checkout -b feat/minha-ideia`
2. Rode o playground com `npm start` e os testes com `npm test`
3. Toda mudança na linguagem precisa de teste em `tests/`
4. Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat:`, `fix:`, `docs:`)
5. Abra um Pull Request

## Onde mexer

| Quero... | Arquivo |
|---|---|
| Adicionar uma palavra-chave ou operador | `src/lexer.js` e `src/parser.js` |
| Mudar o comportamento de uma instrução | `src/interpreter.js` |
| Criar uma função nativa | `src/builtins.js` (implementação + `DOCS`) |
| Melhorar uma mensagem de erro | onde o erro é lançado; use `.withHint()` |
| Adicionar um exemplo | `exemplos/*.jab` + `exemplos/index.json` |

## Padrões

- Sem dependências externas: o projeto é plug and play
- Mensagens de erro em português claro, sempre que possível com dica
