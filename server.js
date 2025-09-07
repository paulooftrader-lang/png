// Importação das dependências necessárias
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const docx_pdf = require('docx-pdf');
const path = require('path');

// --- CONFIGURAÇÃO INICIAL ---
const app = express();
const PORT = 4242;

// --- CONFIGURAÇÃO DO STRIPE ---
// IMPORTANTE: Substitua pela sua CHAVE SECRETA do Stripe (sk_test_51S3O1gCXVUgNP42UPalBKeuxhGNPffCjiSRuQJdBny2Q4BBtYrTHklCwaQlvE7LybuSC3paFetp4ZrgQC6PZuQl100ks1rAUl)
const stripe = require('stripe')('sk_test_51S3O1gCXVUgNP42UPalBKeuxhGNPffCjiSRuQJdBny2Q4BBtYrTHklCwaQlvE7LybuSC3paFetp4ZrgQC6PZuQl100ks1rAUl2');
// IMPORTANTE: Substitua pelo seu segredo do endpoint de webhook (whsec_...)
const endpointSecret = 'whsec_fc396adc0a9cd5f2bf8e2e62336b8f0d60df1bcf4773961a7a5f4fa7e94e2c76';


// --- MIDDLEWARE ---
// Habilita o CORS para permitir que o frontend se comunique com este servidor
app.use(cors());

// Middleware para processar webhooks do Stripe
// É importante que seja usado antes do express.json() para o corpo bruto (raw body)
app.post('/stripe-webhook', express.raw({ type: 'application/json' }), (request, response) => {
    const sig = request.headers['stripe-signature'];
    let event;

    try {
        event = stripe.webhooks.constructEvent(request.body, sig, endpointSecret);
    } catch (err) {
        console.error(`Webhook Error: ${err.message}`);
        response.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }

    // Lida com o evento de pagamento bem-sucedido
    if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        console.log('Pagamento bem-sucedido para a sessão:', session.id);
        // AQUI: Adicione a sua lógica para atualizar o status do utilizador no seu banco de dados
        // Por exemplo: marcar o utilizador com o email `session.customer_details.email` como "Pro".
    }

    response.json({ received: true });
});

// Habilita o processamento de JSON para as outras rotas
app.use(express.json());

// Configuração do Multer para upload de ficheiros
const upload = multer({ dest: 'uploads/' }); // Salva os ficheiros temporariamente numa pasta 'uploads'


// --- ENDPOINTS DA API ---

// Endpoint para criar uma intenção de pagamento
app.post('/create-payment-intent', async (req, res) => {
    const { email, name } = req.body;

    // Validação básica
    if (!email || !name) {
        return res.status(400).json({ error: { message: "Email e nome são obrigatórios." }});
    }

    try {
        // 1. Cria um cliente no Stripe (ou encontra um existente)
        let customer = await stripe.customers.create({
            email: email,
            name: name,
        });

        // 2. Cria a Intenção de Pagamento
        const paymentIntent = await stripe.paymentIntents.create({
            customer: customer.id,
            amount: 2900, // O valor é em cêntimos (2900 = R$29,00)
            currency: 'brl', // Moeda: Real Brasileiro
            automatic_payment_methods: {
                enabled: true,
            },
        });
        
        // 3. Envia o client_secret para o frontend
        res.send({
            clientSecret: paymentIntent.client_secret,
        });

    } catch (error) {
        console.error("Erro no Stripe:", error);
        res.status(500).json({ error: { message: "Não foi possível criar a intenção de pagamento." } });
    }
});


// Endpoint para converter Word para PDF (funcionalidade Pro)
app.post('/convert-word-to-pdf', upload.single('wordfile'), (req, res) => {
    if (!req.file) {
        return res.status(400).send('Nenhum ficheiro foi enviado.');
    }

    const inputPath = req.file.path;
    const outputPath = path.join(__dirname, 'converted', `${Date.now()}_documento.pdf`);

    docx_pdf(inputPath, outputPath, (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).send('Ocorreu um erro durante a conversão.');
        }
        console.log('Ficheiro convertido com sucesso:', result);
        // Envia o ficheiro PDF de volta para o utilizador para download
        res.download(outputPath, (err) => {
            if (err) {
                console.error("Erro ao enviar o ficheiro:", err);
            }
            // Limpa os ficheiros temporários se necessário
        });
    });
});


// --- INICIALIZAÇÃO DO SERVIDOR ---
app.listen(PORT, () => console.log(`Servidor a rodar na porta ${PORT}`));

