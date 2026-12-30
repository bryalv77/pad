import { useCallback } from 'react'
import PdfWorkspace from '@/components/pdf/pdf-workspace'
import { emptyPdfPad, type PdfPadData } from '@/lib/pdf-pad'
import { getGuestId, useAppState } from '@/lib/use-app-state'

const PDF_PAD_ID = 'pdf-editor-app'

export default function PdfApp() {
  const [pdf, setPdf] = useAppState<PdfPadData>('pdf', 'document', emptyPdfPad())
  const getAuthToken = useCallback(async () => getGuestId(), [])

  return <PdfWorkspace padId={PDF_PAD_ID} pdf={pdf} onChange={setPdf} getAuthToken={getAuthToken} />
}
