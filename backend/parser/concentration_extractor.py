import re
from typing import Tuple, Optional

class ConcentrationExtractor:
    """
    Извлекает концентрации из текста ингредиентов.
    Поддерживает форматы:
    - Niacinamide 1%
    - Aqua (100000 ppm)
    - Glycerin 0.5%
    - Vitamin C 10%
    """
    
    # Регулярные выражения для разных форматов
    PATTERNS = [
        # "Ingredient 1%" или "Ingredient 1.5%"
        r'^(.+?)\s+(\d+(?:[,.]?\d+)?)\s*%$',
        # "Ingredient (1%)" или "Ingredient (1.5%)"
        r'^(.+?)\s*\((\d+(?:[,.]?\d+)?)\s*%\)$',
        # "Ingredient (100000 ppm)" или "Ingredient (30,000 ppm)"
        r'^(.+?)\s*\((\d+(?:[,.]?\d+)?)\s*ppm\)$',
        # "Ingredient 100000 ppm" или "Ingredient 30,000 ppm"
        r'^(.+?)\s+(\d+(?:[,.]?\d+)?)\s*ppm$',
    ]
    
    @staticmethod
    def extract(ingredient_text: str) -> Tuple[str, Optional[float], Optional[str]]:
        """
        Извлекает концентрацию из текста ингредиента.
        
        Возвращает:
        - clean_name: название ингредиента без концентрации
        - concentration: значение концентрации (в % для ppm конвертируется)
        - unit: единица измерения ('%' или 'ppm')
        """
        original = ingredient_text.strip()
        
        for pattern in ConcentrationExtractor.PATTERNS:
            match = re.match(pattern, original, re.IGNORECASE)
            if match:
                name = match.group(1).strip()
                # Удаляем запятые из числа перед конвертацией (30,000 -> 30000)
                value_str = match.group(2).replace(',', '')
                value = float(value_str)
                
                # Определяем единицу измерения
                if 'ppm' in original.lower():
                    # Конвертируем ppm в % (1% = 10000 ppm)
                    concentration = value / 10000.0
                    unit = 'ppm'
                else:
                    concentration = value
                    unit = '%'
                
                return name, concentration, unit
        
        # Если концентрация не найдена
        return original, None, None
    
    @staticmethod
    def calculate_tier(concentration: Optional[float]) -> str:
        """
        Рассчитывает концентрационный tier на основе значения.
        
        Тиры:
        - high: >= 10%
        - medium_high: 5% - 9.99%
        - medium: 1% - 4.99%
        - low: 0.1% - 0.99%
        - trace: < 0.1% или None
        """
        if concentration is None:
            return 'trace'
        
        if concentration >= 10.0:
            return 'high'
        elif concentration >= 5.0:
            return 'medium_high'
        elif concentration >= 1.0:
            return 'medium'
        elif concentration >= 0.1:
            return 'low'
        else:
            return 'trace'
