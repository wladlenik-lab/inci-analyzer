import re

class IngredientBlockExtractor:
    @staticmethod
    def extract(raw_text: str) -> str:
        """
        Extracts the exact ingredient block from a wall of text.
        Searches for markers like 'Ingredients:', 'Состав:', 'INCI:'.
        If no marker is found, returns the text as-is.
        """
        # Common markers for ingredient lists
        markers = [
            r"ingredients\s*:", r"состав\s*:", r"inci\s*:", r"composition\s*:", 
            r"ingredients/состав:", r"склад:"
        ]
        
        # Build regex to find the start marker and capture everything until the end of the text
        # or until a very obvious new line/paragraph that clearly separates from ingredients.
        # But cosmetics labels often don't have clear ends to the list.
        pattern_str = r"(?i)(" + "|".join(markers) + r")\s*(.*)"
        pattern = re.compile(pattern_str, re.DOTALL)
        
        match = pattern.search(raw_text)
        if match:
            # Group 2 contains text after the marker
            block = match.group(2).strip()
            
            # Additional heuristic: cut off at "Made in...", "Manufactured by", "Срок годности"
            stop_markers = [
                r"made in", r"manufactured by", r"срок годности", r"хранить при", 
                r"производитель", r"dist\.", r"объем", r"volume", r"www\.", r"\d+ ml"
            ]
            stop_pattern = re.compile(r"(?i)(" + "|".join(stop_markers) + r")")
            
            stop_match = stop_pattern.search(block)
            if stop_match:
                block = block[:stop_match.start()].strip()
                
            return block
            
        return raw_text.strip()
