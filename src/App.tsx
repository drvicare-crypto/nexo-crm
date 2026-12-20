import { useEffect, useState } from 'react';
import Layout, { type View } from './components/Layout';
import Dashboard from './components/Dashboard';
import Contacts from './components/Contacts';
import Conversations from './components/Conversations';
import Pipeline from './components/Pipeline';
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

  return (
    <>
      <Layout
        view={view}
        onNavigate={setView}
        storageError={crm.storageError}
        onDismissStorageError={() => crm.setStorageError('')}
      >
        {view === 'panel' && (
          <Dashboard
            data={crm.data}
            contactById={crm.contactById}
            onOpenConversation={openConversation}
            onGoPipeline={() => setView('pipeline')}
          />
        )}

        {view === 'contactos' && (
          <Contacts
            contacts={crm.data.contacts}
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
            conversations={crm.data.conversations}
            contacts={crm.data.contacts}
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

        {view === 'pipeline' && (
          <Pipeline
            opportunities={crm.data.opportunities}
            contacts={crm.data.contacts}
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
