import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'

export default function AdminCategoriesTab({ categories, onRefresh }) {
  const { showToast } = useToast()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      await adminApi.createCategory({ name: name.trim(), description: description.trim() })
      setName('')
      setDescription('')
      showToast({ title: 'Category created', message: 'Category added.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Create failed',
        message: extractApiError(err, 'Could not create category.'),
        variant: 'danger',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleToggle = async (cat) => {
    setBusy(true)
    try {
      await adminApi.updateCategory(cat.id, { is_active: !cat.is_active })
      showToast({ title: 'Category updated', message: `${cat.name} updated.`, variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: extractApiError(err, 'Could not update category.'),
        variant: 'danger',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (catId) => {
    setBusy(true)
    try {
      await adminApi.deleteCategory(catId)
      showToast({ title: 'Category deleted', message: 'Removed.', variant: 'info' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Delete blocked',
        message: extractApiError(err, 'Cannot delete category.'),
        variant: 'danger',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-5 sm:grid-cols-12"
      >
        <div className="sm:col-span-4">
          <input
            type="text"
            aria-label="Category name"
            placeholder="Category name (e.g. Comedy)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-6">
          <input
            type="text"
            aria-label="Category description"
            placeholder="Short description..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="w-full rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
          >
            Add Category
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {categories.map((cat) => (
              <tr key={cat.id} className="hover:bg-zinc-800/40">
                <td className="px-4 py-3 font-semibold text-zinc-50">{cat.name}</td>
                <td className="px-4 py-3 text-zinc-400">{cat.slug}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                      cat.is_active
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {cat.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggle(cat)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      {cat.is_active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(cat.id)}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
