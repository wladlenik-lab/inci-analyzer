class IngredientSplitter:
    @staticmethod
    def split(text: str) -> list[str]:
        """
        Splits clean text into a list of ingredients.
        Handles commas and semicolons. Ignores delimiters inside parentheses.
        Handles synonym slashes (e.g. 'Aqua / Water' -> 'Aqua').
        Handles chemical names with commas after digits (e.g., '1,2-Hexanediol').
        """
        result = []
        current = []
        paren_level = 0
        prev_char = ''
        
        for char in text:
            if char == '(':
                paren_level += 1
                current.append(char)
            elif char == ')':
                paren_level = max(0, paren_level - 1)
                current.append(char)
            elif (char == ',' or char == ';') and paren_level == 0:
                # Don't split on comma if previous char is digit (chemical names like 1,2-Hexanediol)
                if char == ',' and prev_char.isdigit():
                    current.append(char)
                else:
                    result.append(''.join(current))
                    current = []
            else:
                current.append(char)
            prev_char = char
                
        if current:
            result.append(''.join(current))
            
        cleaned_result = []
        for item in result:
            item = item.strip()
            # Handle standard synonym slash with spaces " / ". 
            # We don't want to split "Caprylic/Capric Triglyceride"
            if ' / ' in item:
                parts = item.split(' / ')
                item = parts[0].strip()
            # Trim trailing dot if any
            item = item.rstrip('.')
            
            if item:
                cleaned_result.append(item)
                
        return cleaned_result
