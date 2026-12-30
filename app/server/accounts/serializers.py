from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

User = get_user_model()


def check_email_is_free(value):
    """Return the address in lowercase, or refuse it if an account uses it."""
    value = value.lower()
    if User.objects.filter(email__iexact=value).exists():
        raise serializers.ValidationError("An account with this email already exists.")
    return value


def check_username_is_free(value, user=None):
    """Refuse a name used by someone else. The user can change the case of their own name."""
    if User.objects.filter(username__iexact=value).exclude(pk=user and user.pk).exists():
        raise serializers.ValidationError("This username is already taken.")
    return value


class UserSerializer(serializers.ModelSerializer):
    # False for an account created with Google or GitHub: it cannot change its email or password
    has_password = serializers.BooleanField(source="has_usable_password", read_only=True)

    class Meta:
        model = User
        fields = ("id", "email", "username", "date_joined", "has_password", "theme", "text_size", "language")
        read_only_fields = fields


class SettingsSerializer(serializers.ModelSerializer):
    """What the user changes freely. The email and the password have their own endpoints."""

    username = serializers.CharField(max_length=150)

    class Meta:
        model = User
        fields = ("username", "theme", "text_size", "language")

    def validate_username(self, value):
        return check_username_is_free(value, self.instance)

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        # Only these columns: never write back an email changed in the meantime
        instance.save(update_fields=list(validated_data))
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, style={"input_type": "password"})
    new_password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate_new_password(self, value):
        validate_password(value, user=self.context["user"])
        return value


class ChangeEmailSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate_email(self, value):
        return check_email_is_free(value)


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate_email(self, value):
        return check_email_is_free(value)

    def validate_username(self, value):
        return check_username_is_free(value)

    def validate(self, attrs):
        validate_password(attrs["password"], user=User(email=attrs["email"], username=attrs["username"]))
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class ConfirmEmailSerializer(serializers.Serializer):
    token = serializers.CharField()


class ResendConfirmationSerializer(serializers.Serializer):
    email = serializers.EmailField()


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})


class AuthResponseSerializer(serializers.Serializer):
    token = serializers.CharField()
    user = UserSerializer()

class DeleteSerializer(serializers.Serializer):
    # Accounts with a local password confirm with it
    password = serializers.CharField(
        write_only=True, required=False, style={"input_type": "password"}
    )
    # Accounts created through Google or GitHub have no password: they type their email
    email = serializers.EmailField(required=False)

class OAuthAuthorizeResponseSerializer(serializers.Serializer):
    authorization_url = serializers.URLField()
    state = serializers.CharField()


class OAuthCallbackSerializer(serializers.Serializer):
    code = serializers.CharField()
    state = serializers.CharField()

class ErrorSerializer(serializers.Serializer):
    detail = serializers.CharField()