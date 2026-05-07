import cv2
import numpy as np

class ImagePreprocessor:
    @staticmethod
    def process(image_bytes: bytes) -> bytes:
        """
        Preprocesses image for better OCR results.
        - Converts from bytes to OpenCV image
        - Converts to grayscale
        - Applies adaptive thresholding for better contrast
        - Denoising
        - Output back to bytes (jpeg)
        """
        # Decode bytes to numpy array then to cv2 image
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            raise ValueError("Invalid image provided")

        # Convert to grayscale
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        
        # Apply slight blur to reduce noise
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        
        # Adaptive thresholding
        thresh = cv2.adaptiveThreshold(
            blur, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, 
            cv2.THRESH_BINARY, 11, 2
        )
        
        # Denoising
        denoised = cv2.fastNlMeansDenoising(thresh, None, 10, 7, 21)
        
        # NOTE: Skew detection/rotation could be added here if needed, 
        # but modern Vision APIs handle rotation internally.
        # We skip manual rotation interpolation to preserve text quality.
        
        # Encode back to JPEG bytes
        is_success, buffer = cv2.imencode(".jpg", denoised)
        if not is_success:
            raise RuntimeError("Failed to encode processed image")
            
        return buffer.tobytes()
