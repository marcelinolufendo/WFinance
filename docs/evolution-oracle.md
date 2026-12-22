# WFinance com a Evolution API num servidor grátis da Oracle Cloud

Este guia põe o WFinance, a base de dados e a Evolution API numa máquina **Always Free** da Oracle.
O servidor Contabo e o Coolify não são tocados.

## Antes de começar

- **A Evolution API não é oficial.** Liga-se como o WhatsApp Web, o que vai contra os termos do WhatsApp:
  o número **pode ser bloqueado**. Use um número só para testes, nunca o principal da empresa, e evite
  envios em massa.
- Precisa de: conta na Oracle Cloud (pede cartão para confirmar a identidade), um número com WhatsApp
  num telemóvel, e um domínio. Um subdomínio grátis do [DuckDNS](https://www.duckdns.org) serve.

## 1. Criar a máquina

1. Crie a conta em <https://www.oracle.com/cloud/free/>. A região escolhida no registo não se muda depois.
2. **Compute → Instances → Create instance**.
3. Imagem: **Ubuntu 24.04**. Forma: **Ampere → VM.Standard.A1.Flex**, **2 OCPU e 12 GB** de memória.
   Confirme que aparece a etiqueta *Always Free-eligible*.
4. Rede: deixe criar uma rede nova, com **endereço IPv4 público**.
5. Chave SSH: **Generate a key pair** e guarde o ficheiro da chave privada.
6. **Create**. Anote o endereço público.

Se aparecer *Out of capacity*, tente outro *availability domain* ou volte a tentar mais tarde.

> A Oracle pode recuperar máquinas grátis paradas (CPU, rede e memória abaixo de 20% durante 7 dias).
> Veja os limites atuais em
> <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm>. Guarde cópias da base de dados.

## 2. Abrir as portas 80 e 443

Na consola: **Networking → Virtual cloud networks → a sua rede → Security Lists → Default →
Add Ingress Rules**. Origem `0.0.0.0/0`, protocolo TCP, portas de destino `80,443`.
**Não abra a porta 8080.**

Entre no servidor (no seu computador):

```bash
chmod 600 chave.key
ssh -i chave.key ubuntu@IP_DO_SERVIDOR
```

Já no servidor, abra também a firewall do Ubuntu da Oracle:

```bash
sudo iptables -I INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 3. Apontar o domínio

No DuckDNS, crie um subdomínio e ponha o IP público do servidor. Confirme com
`ping o-seu-nome.duckdns.org`: tem de mostrar esse IP.

## 4. Instalar o Docker e o WFinance

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

Volte a entrar por SSH e descarregue o código. Antes de a pull request ser aceite, o código está na
branch `evolution-api`; depois, use `teste`:

```bash
git clone --branch evolution-api https://github.com/marcelinolufendo/WFinance.git
cd WFinance
cp .env.evolution.example .env.evolution
chmod 600 .env.evolution
nano .env.evolution
```

Preencha `DOMAIN`, `ADMIN_PASSWORD` (a sua palavra-passe de entrada) e, em `POSTGRES_PASSWORD`,
`EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_TOKEN` e `SECRET_KEY`, um valor diferente em cada,
gerado com `openssl rand -hex 24`.
O botão **Sugerir resposta** precisa de `ANTHROPIC_API_KEY`; sem ela, o resto funciona.

Para não repetir opções, crie um atalho e arranque:

```bash
echo "alias wf='docker compose -f docker-compose.evolution.yaml --env-file .env.evolution'" >> ~/.bashrc
source ~/.bashrc
wf up -d --build
wf ps
```

A primeira vez demora vários minutos. Todos os serviços devem ficar *running*.

## 5. Criar a instância e o webhook

```bash
wf exec backend python -m app.evolution_setup
```

Deve dizer que criou a instância e configurou o webhook. Pode repetir sem problema.

## 6. Ligar o WhatsApp (código QR)

O painel da Evolution só está acessível por um túnel SSH. **No seu computador**, noutra janela:

```bash
ssh -i chave.key -L 8080:localhost:8080 ubuntu@IP_DO_SERVIDOR
```

Com essa janela aberta:

1. Abra <http://localhost:8080/manager>.
2. Em *Server URL* ponha `http://localhost:8080`, em *API Key Global* a `EVOLUTION_API_KEY`, e **Login**.
3. Abra a instância **wfinance** e carregue em **Get QR Code**.
4. No telemóvel: **WhatsApp → Dispositivos associados → Associar dispositivo** e leia o código.

O estado passa a **Connected**. Pode fechar o túnel.

## 7. Testar

1. Abra `https://o-seu-nome.duckdns.org` e entre com o utilizador e a palavra-passe do `.env.evolution`.
2. De **outro** telemóvel, envie uma mensagem ao número ligado. Deve aparecer em **Conversas**.
3. Responda pela aplicação e confirme que chega.
4. Envie uma imagem e um áudio.

O assistente automático vem desligado. Só o ligue (menu **Assistente**) depois de testar:
quando ligado, responde a clientes reais nas conversas que lhe forem entregues.

## Manutenção

```bash
wf logs -f backend evolution   # ver o que se passa
git pull && wf up -d --build   # atualizar
wf exec db pg_dump -U wfinance wfinance > copia-$(date +%F).sql   # cópia de segurança
```

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| O site não abre | Portas 80/443 (passo 2) e domínio (passo 3); `wf logs caddy` |
| "Não foi possível falar com o WhatsApp" | O estado no painel da Evolution; volte a ler o QR |
| Não chegam mensagens | Repita o passo 5 e veja `wf logs backend evolution` |
| O QR não aparece | `wf restart evolution` e tente de novo |

## Diferenças em relação à API oficial

- Não há modelos aprovados nem janela de 24 horas nas conversas. As campanhas continuam limitadas a
  quem escreveu nas últimas 24 horas, para reduzir o risco de bloqueio.
- Só conversas individuais: grupos e estados são ignorados.
- O que responder **diretamente no telemóvel** não aparece no WFinance.
- O telemóvel tem de continuar com o WhatsApp ativo; se ficar muito tempo sem ligação, é preciso ler o QR outra vez.

## Sobre a Evolution API

O WFinance usa a [Evolution API](https://github.com/EvolutionAPI/evolution-api) 2.3.7, sob Apache 2.0
com condições adicionais, entre elas a de informar no sistema que é usada (o WFinance mostra-o no menu
**Assistente**). A versão 2.4 exige registar uma licença junto do fabricante; antes de atualizar, leia os
termos.

## Voltar à API oficial

O `docker-compose.yaml` (Coolify) não mudou e usa a API oficial. Noutra instalação, basta
`WHATSAPP_PROVIDER=cloud` e as quatro variáveis `WHATSAPP_*`.
