import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCreateCampaign } from '@/api/campaigns'
import { CampaignImport } from '@/components/CampaignImport'
import { Button, Input, Label, Modal, Textarea } from '@/components/ui'
import { useApp } from '@/stores/app'

export function CampaignForm({ onDone }: { onDone?: () => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const create = useCreateCampaign()
  const setCampaign = useApp((s) => s.setCampaign)
  const navigate = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const campaign = await create.mutateAsync({ name: name.trim(), description: description || null })
    setCampaign(campaign.id)
    navigate('/')
    onDone?.()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <Label htmlFor="c-name">Name</Label>
        <Input id="c-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Der Fluch von Strahd" />
      </div>
      <div>
        <Label htmlFor="c-desc">Beschreibung (optional)</Label>
        <Textarea id="c-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      {create.isError && <p className="text-sm text-danger">{create.error.message}</p>}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={!name.trim() || create.isPending}>
          Kampagne anlegen
        </Button>
      </div>
    </form>
  )
}

export function NewCampaignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Neue Kampagne">
      <div className="space-y-5 p-4">
        <CampaignForm onDone={onClose} />
        <div className="border-t border-border pt-4">
          <CampaignImport onDone={onClose} />
        </div>
      </div>
    </Modal>
  )
}
