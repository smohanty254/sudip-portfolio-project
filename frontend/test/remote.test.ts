/**
 * @jest-environment jsdom
 */
import React from 'react'
import { expect, jest, test } from '@jest/globals'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

const unmountRemote = jest.fn()
const mountRemote = jest.fn<(element: HTMLElement) => () => void>().mockReturnValue(unmountRemote)
jest.unstable_mockModule('form_designer/mount', () => ({ mount: mountRemote }), { virtual: true })

test('mounts and cleans up the federated form designer', async () => {
  const { default: FormDesignerRemote } = await import('../src/FormDesignerRemote')
  const { unmount } = render(React.createElement(FormDesignerRemote))
  await waitFor(() => expect(mountRemote).toHaveBeenCalledTimes(1))
  expect(screen.queryByRole('status')).toBeNull()
  unmount()
  expect(unmountRemote).toHaveBeenCalledTimes(1)
})

test('shows a useful error when the remote fails to mount', async () => {
  const { default: FormDesignerRemote } = await import('../src/FormDesignerRemote')
  mountRemote.mockImplementationOnce(() => { throw new Error('Remote unavailable') })
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    render(React.createElement(FormDesignerRemote))
    expect((await screen.findByRole('alert')).textContent).toContain('form designer could not be loaded')
    expect(log).toHaveBeenCalled()
  } finally {
    cleanup()
    log.mockRestore()
  }
})
