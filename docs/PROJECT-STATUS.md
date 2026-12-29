# Build status

## Working in this starter
- Customer temporary session creation and upload endpoint.
- File allow-list and 20 MB default upload cap.
- MySQL order/session persistence.
- Owner login and JWT-protected order management endpoints.
- Real-time Socket.IO events.
- QR display, customer portal, order tracking UI and dashboard UI.
- Automatic retention cleanup (default 24 hours).
- Windows PDF print polling agent (requires local setup and actual printer).

## Not yet implemented / requires further work
- Secure public production deployment and HTTPS domain configuration.
- Dedicated print-agent credential provisioning/revocation.
- Signature-based file inspection and antivirus scanning.
- PDF/image preview and PDF page counting.
- Image-to-print conversion, copies/duplex/color mapping to the exact driver.
- Verified physical output sensors; Windows process exit is not physical-paper proof.
- 3D animated video demonstration; current dashboard uses a CSS printer illustration.
- Full automated tests and penetration testing.
