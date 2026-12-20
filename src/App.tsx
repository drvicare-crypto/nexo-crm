import { useEffect, useState } from 'react';
import Layout, { type View } from './components/Layout';
import Dashboard from './components/Dashboard';
import Contacts from './components/Contacts';
import Conversations from './components/Conversations';
import Pipeline from './components/Pipeline';
import Integrations from './components/Integrations';
import AiAssistant from './components/AiAssistant';
import Toast, { type ToastData } from './components/Toast';
import { useCrmData } from './hooks/useCrmData';

/**
 * Nexo CRM — aplicación principal.
 * Solo orquesta: guarda qué módulo se está viendo, qué conversación está
 * seleccionada y el mensaje temporal (toast). Los datos viven en
 * `useCrmData` y la persistencia en el servicio de almacenamiento.
 */
export default function App() {
  const crm = useCrmData();
  const [view, setView] = useState<View>('panel');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function showToast(text: string, kind: 'success' | 'error') {
    setToast({ id: Date.now(), kind, text });
  }

  function openConversation(conversationId: string) {
    setSelectedConversationId(conversationId);
    setView('conversaciones');
  }

  const data = crm.data;

  // Mientras llegan los datos (LocalStorage o Supabase), no se muestra
  // ninguna pantalla con información incompleta.
  if (!crm.ready || data === null) {
    return (
      <div className="loading-screen">
        <div className="loading-card">
          <div className="brand-mark" aria-hidden="true">N</div>
          <h1>Nexo CRM</h1>
          <p>Cargando datos…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Layout
        view={view}
        onNavigate={setView}
        storageMode={crm.storageMode}
        storageError={crm.storageError}
        onDismissStorageError={() => crm.setStorageError('')}
      >
        {view === 'panel' && (
          <Dashboard
            data={data}
            contactById={crm.contactById}
            onOpenConversation={openConversation}
            onGoPipeline={() => setView('pipeline')}
          />
        )}

        {view === 'contactos' && (
          <Contacts
            contacts={data.contacts}
            conversationsByContactId={crm.conversationsByContactId}
            opportunitiesByContactId={crm.opportunitiesByContactId}
            onAdd={crm.addContact}
            onUpdate={crm.updateContact}
            onToast={showToast}
            onGoConversations={() => setView('conversaciones')}
            onGoPipeline={() => setView('pipeline')}
          />
        )}

        {view === 'conversaciones' && (
          <Conversations
            conversations={data.conversations}
            contacts={data.contacts}
            contactById={crm.contactById}
            selectedId={selectedConversationId}
            onSelect={setSelectedConversationId}
            onReply={crm.replyToConversation}
            onChangeStatus={crm.changeConversationStatus}
            onChangePriority={crm.changeConversationPriority}
            onCreate={crm.addConversation}
            onToast={showToast}
          />
        )}

        {view === 'integraciones' && <Integrations onToast={showToast} />}

        {view === 'asistente' && <AiAssistant contacts={data.contacts} />}

        {view === 'pipeline' && (
          <Pipeline
            opportunities={data.opportunities}
            contacts={data.contacts}
            contactById={crm.contactById}
            onCreate={crm.addOpportunity}
            onUpdate={crm.updateOpportunity}
            onChangeStage={crm.changeOpportunityStage}
            onToast={showToast}
          />
        )}
      </Layout>

      <Toast toast={toast} />
    </>
  );
}
