/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Modality } from '@google/genai';

class ImageGeneratorApp {
  private readonly ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });

  // UI Elements
  private readonly promptInput = document.getElementById(
    'prompt-input'
  ) as HTMLTextAreaElement;
  private readonly generateButton = document.getElementById(
    'generate-button'
  ) as HTMLButtonElement;
  private readonly generateButtonText = document.getElementById(
    'generate-button-text'
  ) as HTMLSpanElement;
  private readonly imageContainer = document.getElementById(
    'image-container'
  ) as HTMLDivElement;
  private readonly loader = document.getElementById('loader') as HTMLDivElement;
  private readonly errorMessage = document.getElementById(
    'error-message'
  ) as HTMLParagraphElement;
  private readonly placeholderContent = document.getElementById(
    'placeholder-content'
  ) as HTMLDivElement;
  private readonly placeholderText = document.getElementById(
    'placeholder-text'
  ) as HTMLParagraphElement;

  // Modal Elements
  private readonly modal = document.getElementById('modal') as HTMLDivElement;
  private readonly modalImage = document.getElementById(
    'modal-image'
  ) as HTMLImageElement;
  private readonly modalClose = document.getElementById(
    'modal-close'
  ) as HTMLButtonElement;
  private readonly modalOverlay = document.querySelector(
    '.modal-overlay'
  ) as HTMLDivElement;
  private readonly downloadButton = document.getElementById(
    'download-button'
  ) as HTMLAnchorElement;

  // New Controls
  private readonly modelSelector = document.getElementById(
    'model-selector'
  ) as HTMLSelectElement;
  private readonly uploadSection = document.getElementById(
    'upload-section'
  ) as HTMLDivElement;
  private readonly imageUploadInput = document.getElementById(
    'image-upload-input'
  ) as HTMLInputElement;

  // State
  private selectedModel: string;
  private uploadedImageData: { base64: string; mimeType: string } | null = null;

  constructor() {
    this.selectedModel = this.modelSelector.value;
    this.attachEventListeners();
    this.updateUIForSelectedModel();
  }

  private attachEventListeners() {
    this.generateButton.addEventListener('click', () => this.processRequest());
    this.promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.processRequest();
      }
    });

    this.modelSelector.addEventListener('change', () => this.handleModelChange());
    this.imageUploadInput.addEventListener('change', (e) =>
      this.handleImageUpload(e)
    );

    this.modalClose.addEventListener('click', () => this.closeModal());
    this.modalOverlay.addEventListener('click', () => this.closeModal());
  }

  private handleModelChange() {
    this.selectedModel = this.modelSelector.value;
    this.uploadedImageData = null;
    this.updateUIForSelectedModel();
    this.resetImageContainer();
  }

  private updateUIForSelectedModel() {
    if (this.selectedModel === 'gemini-2.5-flash-image-preview') {
      // Editing Mode
      this.uploadSection.classList.remove('hidden');
      this.generateButtonText.textContent = 'Apply Edit';
      this.promptInput.placeholder = 'Describe the edit, e.g., "add a hat"';
      this.placeholderText.textContent =
        'Upload an image to start editing';
    } else {
      // Generation Mode
      this.uploadSection.classList.add('hidden');
      this.generateButtonText.textContent = 'Generate';
      this.promptInput.placeholder =
        'A majestic lion wearing a crown, cinematic lighting...';
      this.placeholderText.textContent =
        'Your generated image will appear here';
    }
  }

  private async handleImageUpload(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        this.showError('Please select a valid image file.');
        return;
    }

    try {
        const base64 = await this.fileToBase64(file);
        this.uploadedImageData = { base64, mimeType: file.type };
        this.displayImage(URL.createObjectURL(file), false); // Display local blob URL
    } catch (error) {
        console.error('Error converting file to base64:', error);
        this.showError('Could not process the uploaded image.');
    }
  }

  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result as string;
            // remove the `data:mime/type;base64,` prefix
            resolve(result.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
  }
  
  private setLoading(isLoading: boolean) {
    this.generateButton.disabled = isLoading;
    if (isLoading) {
      this.loader.classList.remove('loader-hidden');
      this.errorMessage.classList.add('error-hidden');
    } else {
      this.loader.classList.add('loader-hidden');
    }
  }

  private showError(message: string) {
    this.errorMessage.textContent = message;
    this.errorMessage.classList.remove('error-hidden');
    this.imageContainer.classList.remove('has-image');
    this.placeholderContent.classList.remove('hidden');
  }
  
  private resetImageContainer() {
    this.imageContainer.classList.remove('has-image');
    this.placeholderContent.classList.remove('hidden');
    const existingImg = this.imageContainer.querySelector('img');
    if (existingImg) {
      existingImg.remove();
    }
  }

  private openModal(imageUrl: string) {
    this.modalImage.src = imageUrl;
    this.downloadButton.href = imageUrl;
    this.modal.classList.remove('modal-hidden');
    document.body.style.overflow = 'hidden';
  }

  private closeModal() {
    this.modal.classList.add('modal-hidden');
    document.body.style.overflow = '';
  }

  private async processRequest() {
    const prompt = this.promptInput.value.trim();
    if (!prompt) {
      this.showError('Please enter a prompt.');
      return;
    }

    this.setLoading(true);

    try {
      if (this.selectedModel === 'gemini-2.5-flash-image-preview') {
        await this.editImage(prompt);
      } else {
        await this.generateImage(prompt);
      }
    } catch (error) {
      console.error(error);
      let userMessage =
        'An error occurred. Please try again.';
      const errorText = String(error).toLowerCase();
      if (
        errorText.includes('429') ||
        errorText.includes('resource_exhausted') ||
        errorText.includes('quota')
      ) {
        userMessage =
          'You have exceeded your API quota. Please wait a while before trying again.';
      }
      this.showError(userMessage);
    } finally {
      this.setLoading(false);
    }
  }

  private async generateImage(prompt: string) {
    const response = await this.ai.models.generateImages({
      model: this.selectedModel,
      prompt,
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/jpeg',
        aspectRatio: '1:1',
      },
    });

    if (response.generatedImages && response.generatedImages.length > 0) {
      const base64ImageBytes = response.generatedImages[0].image.imageBytes;
      const imageUrl = `data:image/jpeg;base64,${base64ImageBytes}`;
      this.displayImage(imageUrl, true);
    } else {
      this.showError(
        'No images were generated. The prompt may have been blocked.'
      );
    }
  }

  private async editImage(prompt: string) {
    if (!this.uploadedImageData) {
      this.showError('Please upload an image to edit.');
      return;
    }

    const imagePart = {
      inlineData: {
        data: this.uploadedImageData.base64,
        mimeType: this.uploadedImageData.mimeType,
      },
    };
    const textPart = { text: prompt };

    const response = await this.ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: { parts: [imagePart, textPart] },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    const imageContent = response.candidates?.[0]?.content.parts.find(
      (part) => part.inlineData
    );

    if (imageContent?.inlineData) {
      const { data, mimeType } = imageContent.inlineData;
      const imageUrl = `data:${mimeType};base64,${data}`;
      this.displayImage(imageUrl, true);
    } else {
      this.showError('Could not edit the image. Please try a different prompt.');
    }
  }
  
  private displayImage(imageUrl: string, isGenerated: boolean) {
    this.resetImageContainer();
    this.imageContainer.classList.add('has-image');
    this.placeholderContent.classList.add('hidden');

    const img = document.createElement('img');
    img.alt = this.promptInput.value;
    img.src = imageUrl;

    img.onload = () => {
      img.classList.add('loaded');
       // Clean up blob URL after image loads
      if (imageUrl.startsWith('blob:')) {
          URL.revokeObjectURL(imageUrl);
      }
    };

    if(isGenerated) {
        img.addEventListener('click', () => this.openModal(imageUrl));
    }
    
    this.imageContainer.appendChild(img);
  }
}

new ImageGeneratorApp();