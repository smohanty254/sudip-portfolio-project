import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { FormTemplate } from './form-template'
import { rebuildSectionOrder } from './form-template'

type FormDesignerStore = {
  template: FormTemplate
  setTemplate: Dispatch<SetStateAction<FormTemplate>>
  selectedSectionId: string
  setSelectedSectionId: (sectionId: string) => void
  selectedQuestionId: string | null
  setSelectedQuestionId: (questionId: string | null) => void
  mode: 'builder' | 'preview'
  setMode: (mode: 'builder' | 'preview') => void
  addSection: () => void
  deleteSection: (sectionId: string) => void
  reorderSections: (fromIndex: number, toIndex: number) => void
}

const StoreContext = createContext<FormDesignerStore | null>(null)

export function createDefaultTemplate(): FormTemplate {
  return {
    id: 'order_intake_v1',
    title: 'Order & Customer Intake',
    description: 'A multi-step order intake form.',
    sections: [{
      id: 'step_customer',
      title: 'Customer details',
      orderIndex: 0,
      questions: [{
        id: 'full_name',
        sectionId: 'step_customer',
        type: 'text',
        label: 'Full name',
        placeholder: 'Enter full name',
        orderIndex: 0,
        validation: { required: true, minLength: 2, maxLength: 120 },
      }, {
        id: 'work_email',
        sectionId: 'step_customer',
        type: 'text',
        label: 'Work email',
        placeholder: 'name@example.com',
        orderIndex: 1,
        validation: { required: true, pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' },
      }],
    }],
  }
}

export function FormDesignerStoreProvider({ children, initialTemplate }: { children: ReactNode; initialTemplate?: FormTemplate }) {
  const [template, setTemplate] = useState(initialTemplate ?? createDefaultTemplate())
  const [selectedSectionId, setSelectedSectionId] = useState(template.sections[0]?.id ?? '')
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null)
  const [mode, setMode] = useState<'builder' | 'preview'>('builder')

  function addSection() {
    setTemplate((current) => {
      const sectionId = crypto.randomUUID()
      const sections = rebuildSectionOrder([...current.sections, { id: sectionId, title: `Step ${current.sections.length + 1}`, orderIndex: current.sections.length, questions: [] }])
      setSelectedSectionId(sectionId)
      return { ...current, sections }
    })
  }

  function deleteSection(sectionId: string) {
    setTemplate((current) => {
      const sections = rebuildSectionOrder(current.sections.filter((section) => section.id !== sectionId))
      if (selectedSectionId === sectionId) setSelectedSectionId(sections[0]?.id ?? '')
      return { ...current, sections }
    })
  }

  function reorderSections(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return
    setTemplate((current) => {
      const sections = [...current.sections]
      const [moved] = sections.splice(fromIndex, 1)
      sections.splice(toIndex, 0, moved)
      return { ...current, sections: rebuildSectionOrder(sections) }
    })
  }

  return <StoreContext.Provider value={{ template, setTemplate, selectedSectionId, setSelectedSectionId, selectedQuestionId, setSelectedQuestionId, mode, setMode, addSection, deleteSection, reorderSections }}>{children}</StoreContext.Provider>
}

export function useFormDesignerStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useFormDesignerStore must be used inside FormDesignerStoreProvider')
  return store
}
