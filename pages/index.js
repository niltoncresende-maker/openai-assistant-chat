import { useState, useEffect, useRef } from 'react';

const OpenAIAssistantChat = () => {
  const [assistants, setAssistants] = useState([]);
  const [selectedAssistant, setSelectedAssistant] = useState('');
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingAssistants, setIsLoadingAssistants] = useState(false);
  const [threadId, setThreadId] = useState(null);
  const [error, setError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('checking');
  
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    checkServerConnection();
  }, []);

  const checkServerConnection = async () => {
    setConnectionStatus('checking');
    
    try {
      const response = await fetch('/api/assistants');
      
      if (response.ok) {
        const data = await response.json();
        setAssistants(data.data || []);
        setConnectionStatus('connected');
        
        if (data.data && data.data.length > 0) {
          setSelectedAssistant(data.data[0].id);
        }
      } else if (response.status === 500) {
        const errorData = await response.json();
        setError(errorData.error || 'Servidor configurado mas API Key da OpenAI inválida');
        setConnectionStatus('error');
      } else {
        throw new Error('API routes não encontradas');
      }
    } catch (err) {
      setError('Este app precisa estar configurado no Vercel com a API Key');
      setConnectionStatus('error');
    }
  };

  const createThread = async () => {
    const response = await fetch('/api/threads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const thread = await response.json();
    return thread.id;
  };

  const addMessageToThread = async (threadId, message) => {
    await fetch(`/api/messages?threadId=${threadId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'user', content: message })
    });
  };

  const runAssistant = async (threadId, assistantId) => {
    const response = await fetch(`/api/runs?threadId=${threadId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assistant_id: assistantId })
    });
    return await response.json();
  };

  const checkRunStatus = async (threadId, runId) => {
    const response = await fetch(`/api/runs?threadId=${threadId}&runId=${runId}`);
    return await response.json();
  };

  const getMessages = async (threadId) => {
    const response = await fetch(`/api/messages?threadId=${threadId}`);
    const data = await response.json();
    return data.data;
  };

  const sendMessage = async () => {
    if (!inputMessage.trim() || !selectedAssistant || isLoading) return;

    const userMessage = inputMessage.trim();
    setInputMessage('');
    setIsLoading(true);
    setError('');

    setMessages(prev => [...prev, { role: 'user', content: userMessage, id: Date.now() }]);

    try {
      let currentThreadId = threadId;
      if (!currentThreadId) {
        currentThreadId = await createThread();
        setThreadId(currentThreadId);
      }

      await addMessageToThread(currentThreadId, userMessage);
      const run = await runAssistant(currentThreadId, selectedAssistant);

      let runStatus = await checkRunStatus(currentThreadId, run.id);
      while (runStatus.status === 'in_progress' || runStatus.status === 'queued') {
        await new Promise(resolve => setTimeout(resolve, 1000));
        runStatus = await checkRunStatus(currentThreadId, run.id);
      }

      if (runStatus.status === 'completed') {
        const threadMessages = await getMessages(currentThreadId);
        const assistantMessage = threadMessages.find(msg => msg.role === 'assistant' && msg.run_id === run.id);
        
        if (assistantMessage) {
          setMessages(prev => [...prev, {
            role: 'assistant',
            content: assistantMessage.content[0]?.text?.value || 'Resposta não encontrada',
            id: assistantMessage.id
          }]);
        }
      }
    } catch (err) {
      setError(err.message);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Erro: ${err.message}`,
        id: Date.now(),
        isError: true
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearConversation = () => {
    setMessages([]);
    setThreadId(null);
    setError('');
  };

  const reloadAssistants = async () => {
    setIsLoadingAssistants(true);
    try {
      const response = await fetch('/api/assistants');
      if (response.ok) {
        const data = await response.json();
        setAssistants(data.data || []);
        if (data.data && data.data.length > 0 && !selectedAssistant) {
          setSelectedAssistant(data.data[0].id);
        }
        setError('');
      }
    } catch (err) {
      setError('Falha ao conectar com o servidor');
    } finally {
      setIsLoadingAssistants(false);
    }
  };

  if (connectionStatus === 'checking') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 w-full max-w-md text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Verificando Configuração</h2>
          <p className="text-gray-600">Conectando com o servidor...</p>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'error') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 w-full max-w-2xl">
          <div className="text-center mb-6">
            <div className="text-red-500 text-6xl mb-4">⚠️</div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Configuração Necessária</h1>
            <p className="text-gray-600">Configure a API Key no Vercel</p>
          </div>
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md mb-6">
            <div className="font-medium">Erro:</div>
            <div>{error}</div>
          </div>
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">📋 Passos:</h3>
              <ol className="list-decimal list-inside space-y-1 text-gray-700 ml-4">
                <li>Vá em Settings → Environment Variables</li>
                <li>Adicione OPENAI_API_KEY</li>
                <li>Faça redeploy</li>
              </ol>
            </div>
          </div>
          <button onClick={checkServerConnection} className="w-full mt-6 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700">
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  // Verifica se o assistant selecionado é o de Temperamentos
  const selectedAssistantData = assistants.find(a => a.id === selectedAssistant);
  const isTemperamentAssistant = selectedAssistantData?.name?.toLowerCase().includes('temperamento');

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Sidebar com link do teste - aparece apenas para Mentor dos Temperamentos */}
      {isTemperamentAssistant && (
        <div className="w-64 bg-white border-r border-gray-200 p-4 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">📋 Teste seu Temperamento</h2>
            <p className="text-sm text-gray-600 mb-3">Faça o teste antes de conversar com o mentor!</p>
            <a 
              href="https://temperam-soxbub.manus.space/" 
              target="_blank" 
              rel="noopener noreferrer"
              className="block w-full bg-blue-600 text-white text-center py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              🔗 Acessar Teste
            </a>
          </div>
          <div className="border-t border-gray-200 pt-4">
            <p className="text-xs text-gray-500">
              💡 <strong>Dica:</strong> Após fazer o teste, volte aqui e compartilhe seu resultado com o mentor para receber orientações personalizadas!
            </p>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col">
        <div className="bg-white shadow-sm border-b border-gray-200 p-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-green-600 rounded-lg p-2 text-white text-2xl">🤖</div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-semibold text-gray-900">Assistant Chat</h1>
                  <span className="text-green-500 text-xl">✓</span>
                </div>
                <div className="flex items-center gap-2">
                  <select value={selectedAssistant} onChange={(e) => setSelectedAssistant(e.target.value)}
                    className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {assistants.map(assistant => (
                      <option key={assistant.id} value={assistant.id}>
                        {assistant.name || `Assistant ${assistant.id.slice(-8)}`}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-gray-500">({assistants.length} disponíveis)</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={clearConversation} className="bg-gray-100 text-gray-700 p-2 rounded-lg hover:bg-gray-200" title="Limpar">
                🗑️
              </button>
              <button onClick={reloadAssistants} disabled={isLoadingAssistants}
                className="bg-gray-100 text-gray-700 p-2 rounded-lg hover:bg-gray-200 disabled:opacity-50">
                ⚙️
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-4xl mx-auto space-y-4">
            {messages.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-6xl mb-4">💬</div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">Inicie uma conversa</h3>
                <p className="text-gray-600">Digite uma mensagem para começar</p>
                <div className="mt-4 bg-green-50 border border-green-200 text-green-700 px-3 py-2 rounded-md text-sm inline-block">
                  ✅ Servidor conectado • {assistants.length} assistants carregados
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`flex items-start gap-3 max-w-3xl ${message.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className={`p-2 rounded-full text-xl ${message.role === 'user' ? 'bg-blue-600' : message.isError ? 'bg-red-100' : 'bg-gray-100'}`}>
                      {message.role === 'user' ? '👤' : '🤖'}
                    </div>
                    <div className={`px-4 py-2 rounded-lg ${
                      message.role === 'user' ? 'bg-blue-600 text-white' : 
                      message.isError ? 'bg-red-50 text-red-700 border border-red-200' : 
                      'bg-white text-gray-900 shadow-sm border border-gray-200'
                    }`}>
                      <div className="whitespace-pre-wrap">{message.content}</div>
                    </div>
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex justify-start">
                <div className="flex items-start gap-3 max-w-3xl">
                  <div className="p-2 rounded-full bg-gray-100 text-xl">🤖</div>
                  <div className="bg-white shadow-sm border border-gray-200 px-4 py-2 rounded-lg">
                    <div className="flex items-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-900"></div>
                      <span>Pensando...</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {error && (
          <div className="max-w-4xl mx-auto px-4 pb-2">
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-md text-sm">{error}</div>
          </div>
        )}

        <div className="bg-white border-t border-gray-200 p-4">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center gap-3">
              <input type="text" value={inputMessage} onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                placeholder="Digite sua mensagem..." disabled={isLoading || !selectedAssistant}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100" />
              <button onClick={sendMessage} disabled={isLoading || !inputMessage.trim() || !selectedAssistant}
                className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed">
                ➤
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function Home() {
  return (
    <>
      <head>
        <title>OpenAI Assistant Chat</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <OpenAIAssistantChat />
    </>
  );
}
