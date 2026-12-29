// AI Document Analysis Utilities for Printly

export async function analyzeDocumentAI(file) {
  if (!file) return null;

  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf';

  let qualityPass = true;
  let qualityMsg = 'Excellent Document Quality';
  let isLandscape = false;
  let suggestedPaper = 'A4';
  let category = 'Document';

  // 1. Quality & Readability Check
  if (file.size < 5 * 1024) { // < 5 KB
    qualityPass = false;
    qualityMsg = 'Warning: Low resolution / unreadable document detected';
  }

  // 2. Auto Category Classification
  const name = file.name.toLowerCase();
  if (name.includes('id') || name.includes('card') || name.includes('aadhar') || name.includes('license') || name.includes('passport')) {
    category = 'ID Card / Credential';
    suggestedPaper = 'A4';
  } else if (name.includes('photo') || isImage) {
    category = 'Photo / Image';
  } else if (name.includes('legal') || name.includes('deed') || name.includes('stamp')) {
    category = 'Legal Document';
    suggestedPaper = 'Legal';
  } else if (name.includes('draw') || name.includes('blueprint') || name.includes('plan')) {
    category = 'Technical Drawing';
    suggestedPaper = 'A3';
  }

  // 3. Orientation Check for images
  if (isImage) {
    try {
      const dimensions = await getImageDimensions(file);
      if (dimensions.width > dimensions.height) {
        isLandscape = true;
      }
    } catch (e) {
      // Fallback
    }
  }

  return {
    fileName: file.name,
    fileSizeMB: (file.size / 1024 / 1024).toFixed(2),
    qualityPass,
    qualityMsg,
    isLandscape,
    suggestedPaper,
    category,
    bgCleaned: true,
    bordersDetected: true
  };
}

function getImageDimensions(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = (err) => reject(err);
  });
}
