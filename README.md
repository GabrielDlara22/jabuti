<div align="center">

<img src="icon.svg" width="88" alt="Jabuti" />

# Jabuti 🐢

**Uma linguagem de programação em português, construída do zero.**
Lexer, parser, interpretador, mensagens de erro que sugerem correções, tartaruga gráfica e um playground estilo IDE no navegador.

### [▶ Abrir o playground](https://gabrieldlara22.github.io/jabuti)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-f7df1e?logo=javascript&logoColor=000)
![Zero dependências](https://img.shields.io/badge/depend%C3%AAncias-0-7ee787)
![Testes](https://img.shields.io/badge/testes-64%20passando-2ea043?logo=node.js&logoColor=fff)
![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

<img src="docs/playground.png" alt="Playground do Jabuti desenhando uma árvore fractal" width="920" />

</div>

---

```jabuti
funcao fib(n) {
  se n < 2 { retorne n }
  retorne fib(n - 1) + fib(n - 2)
}

para i de 0 até 10 {
  escreva("fib({i}) = {fib(i)}")
}

var pares = intervalo(1, 20).filtre(n => n % 2 == 0)
escreva(pares.mapeie(n => n ** 2).soma())
```

## ✨ Destaques

- 🇧🇷 **Sintaxe 100% em português**, com ou sem acentos (`funcao`/`função`, `ate`/`até`)
- 🧠 **Interpretador completo**: closures, recursão, funções de primeira classe, lambdas, escopo léxico, listas, dicionários e interpolação de texto
- 💡 **Erros que ensinam**: apontam linha e coluna com `^` e sugerem a correção ("você quis dizer `enquanto`?")
- 🐢 **Tartaruga gráfica**: desenhe fractais, espirais e mandalas com `frente()` e `direita()`
- 🌳 **Visualizador da árvore sintática (AST)**: veja como o parser enxerga o seu código
- ⚡ **Execução em Web Worker**: a página nunca trava, e o botão Parar interrompe até laços infinitos
- 🔗 **Compartilhamento por link**: o código vai dentro da própria URL, sem servidor
- 💻 **Linha de comando + REPL**: `node bin/jabuti.js programa.jab`
- 📦 **Zero dependências**: nem o editor com realce de sintaxe usa biblioteca

<div align="center">
<img src="docs/fractais.png" alt="Fractais desenhados com a tartaruga" width="820" />
<br /><sub>Floco de Koch, mandala e espiral, desenhados com poucas linhas de Jabuti</sub>
</div>

## 💡 Mensagens de erro que ajudam

O tipo de mensagem que linguagens como Rust e Elm popularizaram, em português:

<img src="docs/erro.png" alt="Mensagem de erro com sugestão" width="640" />

Alguns exemplos do que o Jabuti detecta:

| Código | O Jabuti diz |
|---|---|
| `enquato x < 3 { }` | Você quis dizer `enquanto`? |
| `escreva(contdor)` | `contdor` não foi definida. Você quis dizer `contador`? |
| `se x = 1 { }` | Atribuição (=) usada como condição. Para comparar valores, use `==` |
| `lista[5]` | Índice 5 fora da lista (tamanho 3). Os índices válidos vão de 0 a 2 |
| `"3" * "4"` | Não dá para multiplicar texto com texto. Use `numero(x)` para converter |
| `funcao f() { retorne f() }` | Recursão profunda demais. Confira se a função tem um caso base |

## 🏗️ Como funciona por dentro

```mermaid
flowchart LR
    A["código .jab"] --> B["Lexer<br/><sub>lexer.js</sub>"]
    B -- tokens --> C["Parser<br/><sub>parser.js</sub>"]
    C -- AST --> D["Interpretador<br/><sub>interpreter.js</sub>"]
    D --> E["escreva()<br/>console"]
    D --> F["🐢 comandos<br/>canvas"]
    G["builtins.js<br/><sub>biblioteca padrão</sub>"] --> D
    C -. erros com dica .-> H["errors.js<br/><sub>Levenshtein</sub>"]
    D -. erros com dica .-> H
```

| Etapa | Arquivo | O que faz |
|---|---|---|
| **Análise léxica** | [`src/lexer.js`](src/lexer.js) | Quebra o texto em tokens (números, textos, palavras, operadores), guardando linha e coluna. Trata acentos, escapes e interpolação `{expr}`. |
| **Análise sintática** | [`src/parser.js`](src/parser.js) | Parser **descendente recursivo** para instruções e **Pratt parser** para expressões, com precedência e associatividade (`**` associa à direita). Gera a AST. |
| **Interpretação** | [`src/interpreter.js`](src/interpreter.js) | Percorre a AST (*tree-walking*) com ambientes encadeados. Isso dá escopo léxico e closures. `retorne`, `pare` e `continue` são sinais de controle. Tem limite de passos e de profundidade de recursão. |
| **Biblioteca padrão** | [`src/builtins.js`](src/builtins.js) | Mais de 50 funções nativas: listas, textos, matemática, dicionários e tartaruga gráfica. |
| **Erros** | [`src/errors.js`](src/errors.js) | Formatação com trecho do código e `^`, e sugestões por **distância de Levenshtein**. |
| **Playground** | [`src/ui/`](src/ui) | Editor com realce de sintaxe próprio, execução em Web Worker, animação no canvas e visualizador da AST. |

<details>
<summary><b>🌳 Exemplo de árvore sintática gerada pelo parser</b></summary>
<br />
<img src="docs/ast.png" alt="Visualizador de AST" width="560" />
</details>

## 📖 Guia rápido da linguagem

```jabuti
# Variáveis e constantes
var nome = "Ana"
const PI = 3.14159

# Tipos: número, texto, lógico, nulo, lista, dicionário, função
var lista = [1, 2, 3]
var pessoa = { nome: "Ana", idade: 20 }
escreva(lista[-1], pessoa.nome, pessoa["idade"])

# Condicionais
se idade >= 18 { escreva("adulto") }
senao se idade >= 13 { escreva("adolescente") }
senao { escreva("criança") }

# Laços
para i de 1 ate 10 { }              # inclusivo
para i de 10 ate 0 passo -2 { }
para item em lista { }
para item, indice em lista { }
enquanto x < 100 { x *= 2 }          # pare / continue

# Funções, lambdas e closures
funcao soma(a, b) { retorne a + b }
var dobro = x => x * 2
var area = (b, h) => { retorne b * h / 2 }

# Estilo método: lista.f(x) é o mesmo que f(lista, x)
intervalo(10).filtre(n => n % 3 == 0).mapeie(dobro).soma()

# Interpolação
escreva("{nome} tem {pessoa.idade + 1} anos no ano que vem")

# 🐢 Tartaruga
para i de 1 ate 4 { frente(100); direita(90) }
```

A referência completa das funções fica na aba **📚 Referência** do playground.

## 🚀 Rodando localmente

Só precisa do [Node.js](https://nodejs.org) 18+. Não tem nada para instalar.

```bash
npm start                              # playground em http://localhost:5173
npm test                               # 64 testes
node bin/jabuti.js                     # REPL interativo
node bin/jabuti.js exemplos/ola.jab    # executa um arquivo
node bin/jabuti.js --ast arquivo.jab   # mostra a AST em JSON
node bin/jabuti.js --tokens arquivo.jab
```

## 🧪 Testes

64 testes com o runner nativo do Node, divididos por camada:

- **Lexer**: tokens, acentos, posições, escapes, interpolação e erros léxicos
- **Parser**: 11 casos de precedência/associatividade, instruções e erros com dica
- **Interpretador**: operadores, controle de fluxo, closures, alta ordem, escopo, erros de execução, tartaruga e REPL
- **Exemplos**: todos os programas da pasta `exemplos/` são executados a cada push

## 🛣️ Próximos passos

- [ ] Compilar para bytecode + máquina virtual de pilha
- [ ] `leia()` para entrada do usuário
- [ ] Módulos (`importe "arquivo.jab"`)
- [ ] Extensão de realce de sintaxe para o VS Code
- [ ] Depurador passo a passo no playground

## 📄 Licença

[MIT](LICENSE)
