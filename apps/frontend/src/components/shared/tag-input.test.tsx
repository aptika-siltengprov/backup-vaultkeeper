import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TagInput } from './tag-input'

describe('TagInput', () => {
  it('adds a tag on Enter key press', () => {
    const onChange = vi.fn()
    render(<TagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.change(input, { target: { value: 'mytag' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith(['mytag'])
  })

  it('removes a tag on chip X click', () => {
    const onChange = vi.fn()
    render(<TagInput value={['tag1', 'tag2']} onChange={onChange} />)

    const removeBtn = screen.getByLabelText('Remove tag1')
    fireEvent.click(removeBtn)

    expect(onChange).toHaveBeenCalledWith(['tag2'])
  })

  it('rejects empty tags', () => {
    const onChange = vi.fn()
    render(<TagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('rejects tags over 30 chars', () => {
    const onChange = vi.fn()
    render(<TagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    const longTag = 'a'.repeat(31)
    fireEvent.change(input, { target: { value: longTag } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('rejects duplicate tags', () => {
    const onChange = vi.fn()
    render(<TagInput value={['tag1']} onChange={onChange} />)

    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'tag1' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('trims whitespace from tags', () => {
    const onChange = vi.fn()
    render(<TagInput value={[]} onChange={onChange} />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.change(input, { target: { value: '  mytag  ' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith(['mytag'])
  })

  it('fetches suggestions on mount when suggestionsUrl is provided', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(['react', 'node', 'typescript']),
    } as Response)

    render(<TagInput value={[]} onChange={vi.fn()} suggestionsUrl="/api/tags" />)

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('/api/tags')
    })

    fetchSpy.mockRestore()
  })

  it('filters out already-selected tags from suggestions', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(['react', 'node', 'typescript']),
    } as Response)

    render(<TagInput value={['react']} onChange={vi.fn()} suggestionsUrl="/api/tags" />)

    const input = screen.getByRole('textbox')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 're' } })

    // Only 'node' and 'typescript' start with 're' — no.
    // 'react' starts with 're' but is already selected so should be filtered out.
    // None of 'node', 'typescript' start with 're', so no suggestions should appear
    await vi.waitFor(() => {
      const items = screen.queryAllByRole('listitem')
      expect(items.length).toBe(0)
    })
  })

  it('shows suggestions dropdown matching input', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(['react', 'node', 'typescript']),
    } as Response)

    render(<TagInput value={[]} onChange={vi.fn()} suggestionsUrl="/api/tags" />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 're' } })

    const suggestionItems = await screen.findAllByText(/^re/i)
    expect(suggestionItems).toHaveLength(1)
    expect(suggestionItems[0]).toHaveTextContent('react')
  })

  it('adds tag on suggestion click', async () => {
    const onChange = vi.fn()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(['react', 'node', 'typescript']),
    } as Response)

    render(<TagInput value={[]} onChange={onChange} suggestionsUrl="/api/tags" />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 're' } })

    const suggestionItem = await screen.findByText('react')
    fireEvent.mouseDown(suggestionItem)

    expect(onChange).toHaveBeenCalledWith(['react'])
  })

  it('removes last tag on Backspace when input is empty', () => {
    const onChange = vi.fn()
    render(<TagInput value={['tag1', 'tag2']} onChange={onChange} />)

    const input = screen.getByPlaceholderText('')
    fireEvent.keyDown(input, { key: 'Backspace' })

    expect(onChange).toHaveBeenCalledWith(['tag1'])
  })

  it('supports { tags: string[] } suggestion responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ tags: ['react', 'node', 'typescript'] }),
    } as Response)

    render(<TagInput value={[]} onChange={vi.fn()} suggestionsUrl="/api/projects/tags" />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 're' } })

    expect(await screen.findByText('react')).toBeInTheDocument()
  })

  it('handles non-ok suggestion responses without crashing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: 'Unauthorized' }),
    } as Response)

    render(<TagInput value={[]} onChange={vi.fn()} suggestionsUrl="/api/projects/tags" />)

    const input = screen.getByPlaceholderText('Type a tag and press Enter...')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 're' } })

    expect(screen.queryByText('react')).not.toBeInTheDocument()
  })
})
