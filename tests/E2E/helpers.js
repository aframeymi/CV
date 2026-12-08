// Collects the errors a page reports in the browser console, such as a script blocked by the
// Content Security Policy, so a test can check that a page loaded without any
export function collectConsoleErrors(page) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}
