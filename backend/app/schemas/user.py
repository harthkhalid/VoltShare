from pydantic import BaseModel, EmailStr, Field


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=200)
    is_host: bool = False
    is_driver: bool = True


class UserUpdateRoles(BaseModel):
    is_host: bool | None = None
    is_driver: bool | None = None


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    is_host: bool
    is_driver: bool
    driver_avg_rating: float | None = None
    driver_rating_count: int = 0

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
