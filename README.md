# Sala inteligente — interface SALA v1

HTML, CSS e JavaScript puros, sem bibliotecas ou dependências de produção. Contrato baseado na seção 7 do guia de 03/12/2026.

## Executar

Sirva esta pasta com um servidor estático (por exemplo, a extensão Live Server do VS Code) e abra o endereço localhost no Chrome atualizado do computador. Não use iframe. HTTPS também é compatível. Nenhuma publicação é necessária para controlar o dispositivo local.

Pareie o HC-05 no Windows; selecione a porta serial de saída SPP ao clicar em Conectar. UART do módulo e firmware devem estar em 9600, 8N1. Feche o Monitor Serial. Para teste USB, retire o HC-05 de D0/D1 antes de conectar o Uno. A interface aguarda 1,8 s para eventual reset USB e faz PING e STATUS antes de liberar controles.

O firmware precisa implementar SALA v1: esta interface não instala nem substitui o firmware. Web Bluetooth não serve para HC-05. Smartphones não são alvo desta versão.

## Garantias do cliente

- Uma solicitação pendente, ids 1–65535, LF, STATUS a cada 1 s quando livre, timeout 1500 ms.
- Parser estrito de 15 campos, versão e faixas; enquadramento ASCII de até 160 bytes e timeout parcial 500 ms.
- Estado apresentado vem de STATUS, nunca da intenção de clique. ACK não mede posição física.
- Respostas de outro id não confirmam pedidos. Falhas encerram a sessão sem repetir comandos; reconexão consulta o estado atual.
- Controles indisponíveis sem atualização por 3 s. Logs limitados a 100 linhas.
- LOCAL_ACTIVE mantém a sessão e informa a prioridade dos botões locais.
- Demonstração explicitamente simulada; não comunica com hardware.

## Validação

Execute `node --test tests/protocol.test.js`. Testes físicos de USB, Bluetooth, reset, prioridade local e alimentação precisam ser realizados na bancada com seu firmware. No modo manual, ausência de consultas por 10 s (inclusive aba suspensa) deve retornar a luz a AUTO no firmware, preservando o alvo da porta.
